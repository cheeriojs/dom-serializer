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

render(document, { xmlMode: true });
// <p title="">Caf&#233; &amp; bar<br/></p>

render(document, { encodeEntities: "utf8" });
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

### `encodeEntities`

`boolean | "utf8"`, default: the value of `decodeEntities`

Encode characters reserved in HTML or XML in text and attribute values.

Unless this is `false`, characters outside of the ASCII range will be encoded as well. In HTML, `"utf8"` leaves them as they are, except U+00A0, which becomes `&nbsp;`; if `xmlMode` is `true` or `"foreign"`, it works like `true`.

When HTML output is parsed again, the numeric references of 27 of the 32 C1 controls (U+0080–U+009F) become windows-1252 characters: `&#133;` becomes `…`. In HTML, `encodeEntities: "utf8"` leaves these controls as they are.

> **Security:** Setting this to `false` disables encoding of `<`, `>`, and `&` in text and attribute values. A DOM parsed with `decodeEntities: false` can still contain literal `<` and `&`, so keep encoding on whenever text or attribute values may be untrusted.

### `decodeEntities`

`boolean`, default: `true`

Default for `encodeEntities`. Named to match the parser option of the same name so a single options object can be threaded through parse and serialize. Despite the name, on the serializer this option controls _encoding_ — setting it to `false` carries the same security caveat as `encodeEntities: false`.

### `emptyAttrs`

`boolean`, default: `false` in HTML, `true` in XML, SVG and MathML

Write the value of an empty attribute: `<input checked="">` instead of `<input checked>`.

### `selfClosingTags`

`boolean`, default: `false` in HTML, `true` in XML, SVG and MathML

Close elements without children with `/>`: `<foo/>` instead of `<foo></foo>`. In HTML, this applies only to void elements, such as `br`, which are written as `<br />`; other HTML elements always get an end tag.

### `xmlMode`

`boolean | "foreign"`, default: `false`

Treat the input as an XML document; enables the `emptyAttrs` and `selfClosingTags` options.

If the value is `"foreign"`, it will try to correct mixed-case attribute names.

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
