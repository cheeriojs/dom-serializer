import { encodeXML, escapeAttribute, escapeText, escapeUTF8 } from "entities";

import { attributeNames, elementNames } from "./foreign-names.js";

/** Elements whose text content is never entity-encoded. */
const unencodedElements = new Set(
  "style script xmp iframe noembed noframes plaintext".split(" "),
);

/** HTML void elements — they cannot have children. */
const voidElements = new Set(
  "area base basefont br col command embed frame hr img input isindex keygen link meta param source track wbr".split(
    " ",
  ),
);

/** SVG elements whose children are HTML. */
const svgHtmlParents = ["foreignObject", "desc", "title"];
/** MathML elements whose children are HTML; `annotation-xml` depends on its `encoding`. */
const mathHtmlParents = ["mi", "mo", "mn", "ms", "mtext"];

/** How text and attribute values are escaped. */
export interface Escapes {
  text: (data: string) => string;
  attribute: (value: string) => string;
}

/** How the nodes of one mode are written. */
export interface Writer extends Escapes {
  /** Elements whose text is written as it is. */
  rawText?: ReadonlySet<string>;
  /** The default of `emptyAttrs` and `selfClosingTags`. */
  isXml: boolean;
  /** Always close `br` with `selfClose`: `</br>` would be read as another `<br>`. */
  selfCloseBr?: boolean;
  selfClose: string;
  /** Elements without an end tag. */
  voidElements?: ReadonlySet<string>;
  /** Elements whose children are HTML. */
  htmlParents?: ReadonlySet<string>;
  /** Elements that stay in this mode below `htmlParents`. */
  nonHtmlChildren?: ReadonlySet<string>;
  /** Mixed-case names for lowercase ones. */
  elementNames?: ReadonlyMap<string, string>;
  attributeNames?: ReadonlyMap<string, string>;
}

/** The writer of each mode. */
export type Writers = Record<"html" | "xml" | "svg" | "math", Writer>;

/**
 * Make the writers for a kind of encoding.
 * @param escapes - How HTML, SVG and MathML are escaped.
 * @param xmlEscapes - How XML is escaped.
 * @returns The writer of each mode.
 */
function createWriters(escapes: Escapes, xmlEscapes = escapes): Writers {
  const xml: Writer = { ...xmlEscapes, isXml: true, selfClose: "/>" };
  const foreign: Writer = {
    ...xml,
    ...escapes,
    selfCloseBr: true,
    attributeNames,
  };
  return {
    html: {
      ...escapes,
      rawText: unencodedElements,
      isXml: false,
      selfClose: " />",
      voidElements,
    },
    xml,
    svg: { ...foreign, htmlParents: new Set(svgHtmlParents), elementNames },
    math: {
      ...foreign,
      htmlParents: new Set(mathHtmlParents),
      nonHtmlChildren: new Set(["mglyph", "malignmark"]),
    },
  };
}

/**
 * XML parsers normalize literal carriage returns in text and turn tabs and
 * line breaks in attributes into spaces. Character references survive both.
 * @param encode - The XML encoder.
 * @returns Escapes that preserve the original whitespace.
 */
function createXmlEscapes(encode: (data: string) => string): Escapes {
  return {
    text: (data) =>
      data.includes("\r")
        ? encode(data).replaceAll("\r", "&#13;")
        : encode(data),
    attribute: (value) =>
      /[\t\n\r]/.test(value)
        ? encode(value).replaceAll(
            /[\t\n\r]/g,
            (char) => `&#${char.codePointAt(0)};`,
          )
        : encode(value),
  };
}

/** The writers for each value of `encode`. */
export const allWriters: { utf8: Writers; all: Writers; none: Writers } = {
  // XML does not define `&nbsp;`, which HTML's escaping writes
  utf8: createWriters(
    { text: escapeText, attribute: escapeAttribute },
    createXmlEscapes(escapeUTF8),
  ),
  all: createWriters(
    { text: encodeXML, attribute: encodeXML },
    createXmlEscapes(encodeXML),
  ),
  none: createWriters({
    text: (data) => data,
    attribute: (value) => value.replaceAll('"', "&quot;"),
  }),
};

/**
 * Replace the writers of SVG and MathML with a single one, for
 * `xmlMode: "foreign"`, which doesn't say which of the two it means.
 * @param writers - The writers to take the others from.
 * @returns The writer of each mode.
 */
function mergeForeign(writers: Writers): Writers {
  const foreign: Writer = {
    ...writers.svg,
    htmlParents: new Set([
      ...svgHtmlParents,
      ...mathHtmlParents,
      "annotation-xml",
    ]),
  };
  return { ...writers, svg: foreign, math: foreign };
}

/** The writers of `xmlMode: "foreign"` for each value of `encode`. */
export const foreignWriters: typeof allWriters = {
  utf8: mergeForeign(allWriters.utf8),
  all: mergeForeign(allWriters.all),
  none: mergeForeign(allWriters.none),
};
