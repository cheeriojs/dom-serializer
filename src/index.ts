import { ElementType } from "domelementtype";
import type { AnyNode, Element, Text } from "domhandler";
import { decodeHTMLAttribute } from "entities";

import {
  allWriters,
  foreignWriters,
  type Writer,
  type Writers,
} from "./writers.js";

/**
 * Options for DOM serialization.
 */
export interface DomSerializerOptions {
  /**
   * Print an empty attribute's value.
   * @default xmlMode
   * @example With <code>emptyAttrs: false</code>: <code>&lt;input checked&gt;</code>
   * @example With <code>emptyAttrs: true</code>: <code>&lt;input checked=""&gt;</code>
   */
  emptyAttrs?: boolean;
  /**
   * Print self-closing tags for tags without contents. If `xmlMode` is set,
   * this will apply to all tags. Otherwise, only tags that are defined as
   * self-closing in the HTML specification will be printed as such.
   * @default xmlMode
   * @example With <code>selfClosingTags: false</code>: <code>&lt;foo&gt;&lt;/foo&gt;&lt;br&gt;&lt;/br&gt;</code>
   * @example With <code>xmlMode: true</code> and <code>selfClosingTags: true</code>: <code>&lt;foo/&gt;&lt;br/&gt;</code>
   * @example With <code>xmlMode: false</code> and <code>selfClosingTags: true</code>: <code>&lt;foo&gt;&lt;/foo&gt;&lt;br /&gt;</code>
   */
  selfClosingTags?: boolean;
  /**
   * Treat the input as an XML document; enables the `emptyAttrs` and
   * `selfClosingTags` options.
   *
   * If the value is `"foreign"`, it will try to correct mixed-case attribute
   * names.
   * @default false
   */
  xmlMode?: boolean | "foreign";
  /**
   * Encode characters reserved in HTML or XML in text and attribute values.
   *
   * If `xmlMode` is set or the value is not `'utf8'`, characters outside the
   * ASCII range will also be encoded as numeric entities.
   * HTML reads most C1 controls (U+0080–U+009F) written that way as other
   * characters; outside SVG and MathML, `'utf8'` keeps them.
   *
   * **Security:** Setting this to `false` disables encoding of `<`, `>`, `&`,
   * and (in attribute values) `'` — only `"` in attribute values is escaped.
   * A DOM parsed with `decodeEntities: false` can still contain literal `<`
   * and `&`, so keep encoding on whenever text or attribute values may be
   * untrusted.
   * @default `decodeEntities`
   */
  encodeEntities?: boolean | "utf8";
  /**
   * Default for `encodeEntities`. Named to match the parser option of the
   * same name so a single options object can be threaded through parse and
   * serialize for a faithful round-trip — for example, cheerio parses with
   * `decodeEntities: false` to preserve entity references and passes the
   * same option here so they are not re-encoded.
   *
   * Despite the name, on the serializer this option controls *encoding*.
   * Setting it to `false` carries the same caveat as `encodeEntities: false`
   * — see that option.
   * @default true
   */
  decodeEntities?: boolean;
}

// ── Constants ────────────────────────────────────────────────────────

/** `encoding` values that make the children of MathML `annotation-xml` HTML. */
const reHtmlEncoding = /^(?:text\/html|application\/xhtml\+xml)$/i;

// ── Public API ───────────────────────────────────────────────────────

/**
 * Renders a DOM node or an array of DOM nodes to a string.
 *
 * Can be thought of as the equivalent of the `outerHTML` of the passed
 * node(s).
 * @param node - Node to be rendered.
 * @param options - Changes serialization behavior
 * @returns The markup of the node or nodes.
 */
export function render(
  node: AnyNode | ArrayLike<AnyNode>,
  options: DomSerializerOptions = {},
): string {
  let nodes: ArrayLike<AnyNode> = "length" in node ? node : [node];

  /*
   * A lone top-level root contributes only its children, so unwrap it and let
   * the common `$.html()` path skip a frame.
   */
  const first = nodes.length === 1 ? nodes[0] : undefined;
  if (first?.type === ElementType.Root) {
    nodes = first.children;
  }

  if (nodes.length === 0) return "";

  const { mode, writers } = resolveOptions(options);
  return renderChildren(nodes, options, writers, writers[mode]);
}

// oxlint-disable-next-line import/no-default-export -- Callers import the serializer as the default export.
export default render;

// ── Internal rendering ───────────────────────────────────────────────

/**
 * Find the writers of a render.
 * @param options - The options of the render.
 * @returns The mode of the given nodes, and the writers for the encoding.
 */
function resolveOptions(options: DomSerializerOptions): {
  mode: keyof Writers;
  writers: Writers;
} {
  const { xmlMode, encodeEntities, decodeEntities } = options;
  const isXml = Boolean(xmlMode);

  let encode: keyof typeof allWriters = "all";
  if ((encodeEntities ?? decodeEntities) === false) encode = "none";
  else if (encodeEntities === "utf8" && !isXml) encode = "utf8";

  if (xmlMode === "foreign") {
    return { mode: "svg", writers: foreignWriters[encode] };
  }
  return { mode: isXml ? "xml" : "html", writers: allWriters[encode] };
}

/** A list of siblings that is left to finish once a child's subtree is done. */
interface Frame {
  nodes: ArrayLike<AnyNode>;
  index: number;
  mode: Writer;
  close: string;
  parent: Frame | undefined;
}

/**
 * Render an array of child nodes (skips the single-node wrapping in `render`).
 * @param nodes - The child nodes to render.
 * @param options - The options of the render.
 * @param writers - The writers of the render.
 * @param mode - The writer of the nodes.
 * @returns The markup of the nodes.
 */
// oxlint-disable-next-line complexity, max-statements, max-lines-per-function -- One loop renders the whole tree without recursion, with its state in locals.
function renderChildren(
  nodes: ArrayLike<AnyNode>,
  options: DomSerializerOptions,
  writers: Writers,
  mode: Writer,
): string {
  let output = "";
  let index = 0;
  // Closing tag of the element that `nodes` are the children of
  let close = "";

  // Unfinished sibling lists are kept on this stack.
  let stack: Frame | undefined;
  // Whether each `annotation-xml` with several children met so far has an HTML encoding
  let htmlAnnotations: Map<Element, boolean> | undefined;

  while (true) {
    siblings: while (index < nodes.length) {
      const node = nodes[index++];

      switch (node.type) {
        case ElementType.Tag:
        case ElementType.Script:
        case ElementType.Style: {
          const element = node;
          // The encoding of an `annotation-xml` is kept for the siblings to come
          if (
            mode === writers.math &&
            nodes.length > 1 &&
            (element.parent as Element | null)?.name === "annotation-xml"
          ) {
            htmlAnnotations ??= new Map();
          }
          const writer = getElementMode(
            element,
            mode,
            writers,
            htmlAnnotations,
          );

          // Correct lowercase element names back to their canonical mixed-case form
          const correctedName = writer.elementNames?.get(element.name);
          if (correctedName !== undefined) {
            element.name = correctedName;
          }

          const { name, children } = element;
          const isVoid = writer.voidElements?.has(name);

          let tag = `<${name}${formatAttributes(element.attribs, options, writer)}`;

          if (
            children.length === 0 &&
            ((options.selfClosingTags ?? writer.isXml)
              ? writer.isXml || isVoid
              : writer.selfCloseBr && name === "br")
          ) {
            tag += writer.selfClose;
          } else {
            tag += ">";

            if (
              children.length === 1 &&
              children[0].type === ElementType.Text
            ) {
              // Common `<tag>text</tag>` case: a lone text child cannot descend, so render it directly without a frame.
              tag += renderText(children[0], writer);
              if (!isVoid) tag += `</${name}>`;
            } else if (children.length > 0) {
              const end = isVoid ? "" : `</${name}>`;
              if (index < nodes.length) {
                stack = { nodes, index, mode, close, parent: stack };
                close = end;
              } else {
                // Last sibling: nothing to come back to but the closing tags
                close = end + close;
              }
              nodes = children;
              index = 0;
              mode = writer;
            } else if (!isVoid) {
              tag += `</${name}>`;
            }
          }

          output += tag;
          continue siblings;
        }

        case ElementType.Root: {
          if (index < nodes.length) {
            stack = { nodes, index, mode, close, parent: stack };
            close = "";
          }
          nodes = node.children;
          index = 0;
          continue siblings;
        }

        case ElementType.Directive: {
          output += `<${node.data}>`;
          continue siblings;
        }

        case ElementType.Comment: {
          output += `<!--${node.data}-->`;
          continue siblings;
        }

        case ElementType.CDATA: {
          // Usually a single text node, but the children can be changed or removed
          let data = "";
          for (const child of node.children) {
            if (child.type === ElementType.Text) data += child.data;
          }
          output += `<![CDATA[${data}]]>`;
          continue siblings;
        }

        case ElementType.Text: {
          output += renderText(node, mode);
        }
      }
    }

    output += close;

    if (!stack) return output;
    ({ nodes, index, mode, close, parent: stack } = stack);
  }
}

/**
 * Get the writer of an element from the writer of its siblings, as the
 * parser decides the mode.
 * @param element - The element.
 * @param mode - The writer of the element's siblings.
 * @param writers - The writers of the render.
 * @param htmlAnnotations - Whether each `annotation-xml` with several children met so far has an HTML encoding, if they are kept.
 * @returns The writer of the element.
 */
function getElementMode(
  element: Element,
  mode: Writer,
  writers: Writers,
  htmlAnnotations: Map<Element, boolean> | undefined,
): Writer {
  const parent = mode.htmlParents && (element.parent as Element | null);
  if (parent) {
    if (mode.htmlParents?.has(parent.name)) {
      if (mode.nonHtmlChildren?.has(element.name)) return mode;
      mode = writers.html;
    } else if (mode === writers.math && parent.name === "annotation-xml") {
      // `svg` enters SVG whatever the encoding
      if (element.name === "svg") return writers.svg;
      let isHtml = htmlAnnotations?.get(parent);
      if (isHtml === undefined) {
        isHtml = hasHtmlEncoding(parent.attribs, writers === allWriters.none);
        // Only a parent with several children is asked again
        if (parent.children.length > 1) htmlAnnotations?.set(parent, isHtml);
      }
      if (isHtml) mode = writers.html;
    }
  }

  if (mode === writers.html) {
    if (element.name === "svg") return writers.svg;
    if (element.name === "math") return writers.math;
  }

  return mode;
}

/**
 * Whether the first `encoding` attribute, its name in any case, makes the
 * children of MathML `annotation-xml` HTML.
 * @param attributes - The attributes of the `annotation-xml` element.
 * @param isEncoded - Whether the value is written as it is, so that the parser decodes its character references.
 * @returns Whether the children of the element are HTML.
 */
function hasHtmlEncoding(
  attributes: Record<string, unknown>,
  isEncoded: boolean,
): boolean {
  const key = Object.keys(attributes).find(
    (name) => name.toLowerCase() === "encoding",
  );
  const value = key === undefined ? "" : String(attributes[key]);
  return reHtmlEncoding.test(isEncoded ? decodeHTMLAttribute(value) : value);
}

function renderText(text: Text, writer: Writer): string {
  const data = text.data || "";
  const parent = text.parent as Element | null;
  return parent && writer.rawText?.has(parent.name) ? data : writer.text(data);
}

/**
 * Serialize an element's attribute map to a string.
 *
 * Returns a string with a leading space before each attribute, or an
 * empty string if there are no attributes. This convention lets the
 * caller unconditionally concatenate the result onto the tag name.
 * @param attributes - The attributes of the element.
 * @param options - The options of the render.
 * @param writer - The writer of the element.
 * @returns The attributes, each with a leading space.
 */
function formatAttributes(
  attributes: Record<string, unknown> | undefined,
  options: DomSerializerOptions,
  writer: Writer,
): string {
  const isShowEmpty = options.emptyAttrs ?? writer.isXml;
  let result = "";

  for (const key in attributes) {
    if (!Object.hasOwn(attributes, key)) continue;

    const value = attributes[key];
    const name = writer.attributeNames?.get(key) ?? key;

    result +=
      !isShowEmpty && (value == null || value === "")
        ? ` ${name}`
        : // oxlint-disable-next-line typescript/no-base-to-string -- Attribute values set by hand need not be strings.
          ` ${name}="${writer.attribute(value == null ? "" : String(value))}"`;
  }

  return result;
}
