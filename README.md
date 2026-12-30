# dom-serializer [![Node.js CI](https://github.com/cheeriojs/dom-serializer/actions/workflows/nodejs-test.yml/badge.svg)](https://github.com/cheeriojs/dom-serializer/actions/workflows/nodejs-test.yml)

Renders [domhandler](https://github.com/fb55/domhandler) DOM nodes, such as those parsed by [htmlparser2](https://github.com/fb55/htmlparser2), to a string of HTML or XML.

## Installation

```bash
npm install dom-serializer
```

## Usage

This example also needs htmlparser2: `npm install htmlparser2`.

```js
import render from "dom-serializer";
// Or, in CommonJS: const { render } = require("dom-serializer");
import { parseDocument } from "htmlparser2";

const document = parseDocument('<p title="">Café &amp; bar<br></p>');

render(document);
// <p title>Caf&#233; &amp; bar<br></p>

render(document, { mode: "xml" });
// <p title="">Caf&#233; &amp; bar<br/></p>

render(document, { encode: "utf8" });
// <p title>Café &amp; bar<br></p>
```

## `render`

```ts
function render(
  node: AnyNode | ArrayLike<AnyNode>,
  options?: DomSerializerOptions,
): string;
```

Returns the markup of `node`, a DOM node or an array of DOM nodes. It can be thought of as the equivalent of the `outerHTML` of the passed node(s). A document is rendered as its children.

The [API docs](https://cheeriojs.github.io/dom-serializer/functions/render.html) also link each type to its definition.

## Options

All options are optional.

### `mode`

`"html" | "xml" | "svg" | "math"`, default: `xmlMode`: `"html"`, `"xml"` if it is `true`, or rules between `"svg"` and `"math"` if it is `"foreign"`

What to write the nodes as.

- `"html"`: HTML. SVG and MathML elements in it are written as an HTML parser reads them: with their mixed-case names, and closed with `/>` when they have no children.
- `"xml"`: XML, for every node.
- `"svg"` and `"math"`: SVG or MathML inside HTML, for nodes rendered without their `svg` or `math` element.

### `encode`

`"utf8" | "all" | "none"`, default: `encodeEntities`, then `decodeEntities`: `"all"` if neither is set

How to escape text and attribute values.

- `"utf8"`: escape only the characters that HTML or XML reserve. HTML writes U+00A0 as `&nbsp;`, which XML parsers don't know. For XML 1.1, use `"all"`: its parsers reject or change U+0080–U+009F and U+2028.
- `"all"`: also write characters outside ASCII as numeric character references. HTML parsers read most C1 controls (U+0080–U+009F) written that way as other characters: `&#133;` becomes `…`.
- `"none"`: write text and attribute values as they are, and escape only `"` in attribute values. For a DOM parsed with `decodeEntities: false`, whose text still holds its character references.

> **Security:** with `"none"`, `<` and `&` in text and attribute values are written as they are. Keep encoding on whenever text or attribute values may be untrusted.

### `emptyAttrs`

`boolean`, default: `false` in HTML, `true` in XML, SVG and MathML

Write the value of an empty attribute: `<input checked="">` instead of `<input checked>`.

### `selfClosingTags`

`boolean`, default: `false` in HTML, `true` in XML, SVG and MathML

Close elements without children with `/>`: `<foo/>` instead of `<foo></foo>`. In HTML, this applies only to void elements, such as `br`, which are written as `<br />`; other HTML elements always get an end tag.

### Deprecated options

`xmlMode`, `encodeEntities` and `decodeEntities` still work. They are the defaults of `mode` and `encode`, and `encodeEntities` wins over `decodeEntities`.

htmlparser2 and Cheerio also read `xmlMode` and `decodeEntities` when they parse, and don't know the new options. If the parser gets the same options, keep the old ones in them: with only `encode: "none"`, it decodes `&lt;`, and `render` writes it as `<`.

| Deprecated                                         | Use instead                                                             |
| -------------------------------------------------- | ----------------------------------------------------------------------- |
| `xmlMode: true`                                    | `mode: "xml"`                                                           |
| `xmlMode: "foreign"`                               | `mode: "svg"` or `mode: "math"`; `"foreign"` mixes the rules of the two |
| `encodeEntities: true` or `decodeEntities: true`   | `encode: "all"`                                                         |
| `encodeEntities: false` or `decodeEntities: false` | `encode: "none"`                                                        |
| `encodeEntities: "utf8"`                           | `encode: "utf8"`, or `encode: "all"` if `xmlMode` is set                |

## Ecosystem

| Name                                                          | Description                                             |
| ------------------------------------------------------------- | ------------------------------------------------------- |
| [htmlparser2](https://github.com/fb55/htmlparser2)            | Fast & forgiving HTML/XML parser                        |
| [domhandler](https://github.com/fb55/domhandler)              | Handler for htmlparser2 that turns documents into a DOM |
| [domutils](https://github.com/fb55/domutils)                  | Utilities for working with domhandler's DOM             |
| [css-select](https://github.com/fb55/css-select)              | CSS selector engine, compatible with domhandler's DOM   |
| [cheerio](https://github.com/cheeriojs/cheerio)               | The jQuery API for domhandler's DOM                     |
| [dom-serializer](https://github.com/cheeriojs/dom-serializer) | Serializer for domhandler's DOM                         |

---

LICENSE: MIT
