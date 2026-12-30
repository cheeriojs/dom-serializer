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
   * What to write the nodes as.
   *
   * - `"html"`: HTML. SVG and MathML elements in it are written as an HTML
   *   parser reads them: with their mixed-case names, and closed with `/>`
   *   when they have no children.
   * - `"xml"`: XML, for every node.
   * - `"svg"` and `"math"`: SVG or MathML inside HTML, for nodes rendered
   *   without their `svg` or `math` element.
   * @default `xmlMode`: `"html"`, `"xml"` if it is `true`, or rules between
   * `"svg"` and `"math"` if it is `"foreign"`
   */
  mode?: "html" | "xml" | "svg" | "math";
  /**
   * How to escape text and attribute values.
   *
   * - `"utf8"`: escape only the characters that HTML or XML reserve. HTML
   *   writes U+00A0 as `&nbsp;`, which XML parsers don't know. For XML 1.1,
   *   use `"all"`: its parsers reject or change U+0080–U+009F and U+2028.
   * - `"all"`: also write characters outside ASCII as numeric character
   *   references. HTML parsers read most C1 controls (U+0080–U+009F) written
   *   that way as other characters: `&#133;` becomes `…`.
   * - `"none"`: write text and attribute values as they are, and escape only
   *   `"` in attribute values. For a DOM parsed with `decodeEntities: false`,
   *   whose text still holds its character references.
   *
   * **Security:** with `"none"`, `<` and `&` in text and attribute values are
   * written as they are. Keep encoding on whenever text or attribute values
   * may be untrusted.
   * @default `encodeEntities`, then `decodeEntities`: `"all"` if neither is set
   */
  encode?: "utf8" | "all" | "none";
  /**
   * Write the value of an empty attribute.
   * @default `false` in HTML, `true` in XML, SVG and MathML
   * @example With `emptyAttrs: false`: `<input checked>`
   * @example With `emptyAttrs: true`: `<input checked="">`
   */
  emptyAttrs?: boolean;
  /**
   * Close elements without children with `/>`. In HTML, this applies only
   * to void elements, such as `br`, which are written as `<br />`; other HTML
   * elements always get an end tag.
   * @default `false` in HTML, `true` in XML, SVG and MathML
   * @example With `mode: "xml"` and `selfClosingTags: false`: `<foo></foo>`
   * @example With `selfClosingTags: true`: `<foo></foo><br />`
   */
  selfClosingTags?: boolean;
  /**
   * The default of `mode`.
   * @default false
   * @deprecated Use `mode`: `"xml"` for `true`, and `"svg"` or `"math"` for `"foreign"`, which mixes the rules of the two. A parser that gets the same options still needs `xmlMode`.
   */
  xmlMode?: boolean | "foreign";
  /**
   * The default of `encode`.
   * @default `decodeEntities`
   * @deprecated Use `encode`: `"all"` for `true`, `"none"` for `false`, and `"utf8"` for `"utf8"`, which is `"all"` if `xmlMode` is set.
   */
  encodeEntities?: boolean | "utf8";
  /**
   * The default of `encodeEntities`. Its name is that of the parser's option,
   * so that both can take the same options.
   * @default true
   * @deprecated Use `encode`: `"all"` for `true`, and `"none"` for `false`. A parser that gets the same options still needs `decodeEntities`.
   */
  decodeEntities?: boolean;
}

// ── Constants ────────────────────────────────────────────────────────

/** `encoding` values that make the children of MathML `annotation-xml` HTML. */
const reHtmlEncoding = /^(?:text\/html|application\/xhtml\+xml)$/iu;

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
 * Find the writers of a render. The deprecated options are the defaults of
 * `mode` and `encode`.
 * @param options - The options of the render.
 * @returns The mode of the given nodes, and the writers for the encoding.
 */
// oxlint-disable-next-line max-statements -- One place turns the deprecated options into the new ones.
function resolveOptions(options: DomSerializerOptions): {
  mode: keyof Writers;
  writers: Writers;
} {
  // oxlint-disable-next-line typescript/no-deprecated -- This is the one place that reads them.
  const { xmlMode, encodeEntities, decodeEntities } = options;
  const isXml = Boolean(xmlMode);
  let { mode, encode } = options;

  if (encode === undefined) {
    encode = "all";
    if ((encodeEntities ?? decodeEntities) === false) encode = "none";
    else if (encodeEntities === "utf8" && !isXml) encode = "utf8";
  }

  if (mode === undefined) {
    if (xmlMode === "foreign") {
      return { mode: "svg", writers: foreignWriters[encode] };
    }
    mode = isXml ? "xml" : "html";
  }
  return { mode, writers: allWriters[encode] };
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
/* oxlint-disable complexity, max-depth, max-lines-per-function, max-params, max-statements -- One loop renders the whole tree without recursion, with its state in locals. */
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

  // oxlint-disable-next-line typescript/no-unnecessary-condition -- The loop returns once no siblings are left.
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
/* oxlint-enable complexity, max-depth, max-lines-per-function, max-params, max-statements */

/**
 * Get the writer of an element from the writer of its siblings, as the
 * parser decides the mode.
 * @param element - The element.
 * @param mode - The writer of the element's siblings.
 * @param writers - The writers of the render.
 * @param htmlAnnotations - Whether each `annotation-xml` with several children met so far has an HTML encoding, if they are kept.
 * @returns The writer of the element.
 */
// oxlint-disable-next-line max-params, max-statements -- It checks the parser's rules one after the other, with the state of the render loop.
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

    const value = attributes[key] ?? "";
    const name = writer.attributeNames?.get(key) ?? key;

    result +=
      !isShowEmpty && value === ""
        ? ` ${name}`
        : // oxlint-disable-next-line typescript/no-base-to-string -- Attribute values set by hand need not be strings.
          ` ${name}="${writer.attribute(String(value))}"`;
  }

  return result;
}
