import { type CheerioOptions, load } from "cheerio";
import { Document, Element, Text } from "domhandler";
import { describe, expect, it } from "vitest";
import render from "./index.js";

interface LoadingOptions extends CheerioOptions {
  _useHtmlParser2?: boolean;
  decodeEntities?: boolean;
  encodeEntities?: "utf8";
  selfClosingTags?: boolean;
  emptyAttrs?: boolean;
}

function html(
  preset: LoadingOptions,
  markup: string,
  options: LoadingOptions = {},
) {
  const options_ = { ...preset, ...options };
  const $ = load(markup, options_, true);
  return render($._root, options_);
}

function xml(markup: string, options: LoadingOptions = {}) {
  const options_ = { ...options, xmlMode: true };
  const $ = load(markup, options_, true);
  return render($._root, options_);
}

describe("render DOM parsed with htmlparser2", () => {
  // Only test applicable to the default setup
  describe("(html)", () => {
    const htmlFunction = html.bind(null, { _useHtmlParser2: true });
    /*
     * It doesn't really make sense for {decodeEntities: false}
     * since currently it will convert <hr class='blah'> into <hr class="blah"> anyway.
     */
    it("should handle double quotes within single quoted attributes properly", () => {
      const markup = "<hr class='an \"edge\" case' />";
      expect(htmlFunction(markup)).toStrictEqual(
        '<hr class="an &quot;edge&quot; case">',
      );
    });

    it("should escape entities to utf8 if requested", () => {
      const markup = '<a href="a < b &quot; & c">& " &lt; &gt;</a>';
      expect(
        html({ _useHtmlParser2: true, encodeEntities: "utf8" }, markup),
      ).toStrictEqual(
        '<a href="a &lt; b &quot; &amp; c">&amp; " &lt; &gt;</a>',
      );
    });

    it("should encode non-ASCII text as decimal references by default", () => {
      expect(htmlFunction("<p>ü</p>")).toStrictEqual("<p>&#252;</p>");
    });

    it("should encode noscript text, which htmlparser2 parses as markup", () => {
      const markup =
        "<noscript>&lt;/noscript&gt;&lt;p&gt;text&lt;/p&gt;</noscript>";
      expect(htmlFunction(markup)).toStrictEqual(markup);
    });

    it.each([
      [
        '<svg aria-label="café"><text>café&nbsp;&lt;</text></svg>',
        '<svg aria-label="café"><text>café&nbsp;&lt;</text></svg>',
      ],
      [
        "<math><mi>日本 &amp; é</mi><mo>+</mo></math>",
        "<math><mi>日本 &amp; é</mi><mo>+</mo></math>",
      ],
      [
        '<svg><foreignObject><p title="é">é</p></foreignObject><desc>é</desc></svg>',
        '<svg><foreignObject><p title="é">é</p></foreignObject><desc>é</desc></svg>',
      ],
    ])(
      "should keep utf8 escaping inside SVG and MathML: %s",
      (markup, expected) => {
        expect(
          html({ _useHtmlParser2: true, encodeEntities: "utf8" }, markup),
        ).toStrictEqual(expected);
      },
    );

    it.each([
      ['<svg aria-label="é">é</svg>', '<svg aria-label="&#233;">&#233;</svg>'],
      [
        '<svg><desc><p title="é">é</p></desc></svg>',
        '<svg><desc><p title="&#233;">&#233;</p></desc></svg>',
      ],
    ])(
      "should still fully encode inside SVG and MathML when xmlMode is set: %s",
      (markup, expected) => {
        const $ = load(
          markup,
          { _useHtmlParser2: true } as CheerioOptions,
          true,
        );
        expect(
          render($._root, { encodeEntities: "utf8", xmlMode: "foreign" }),
        ).toStrictEqual(expected);
      },
    );

    it("should stringify non-string attribute values before escaping", () => {
      const $ = load(
        "<div></div>",
        { _useHtmlParser2: true } as CheerioOptions,
        true,
      );
      const div = $("div")[0];

      (div.attribs as Record<string, unknown>)["width"] = 42;

      expect(
        render($._root, { _useHtmlParser2: true } as LoadingOptions),
      ).toStrictEqual('<div width="42"></div>');
    });
  });

  // Run html with default options
  describe(
    "(html, {})",
    testBody.bind(null, html.bind(null, { _useHtmlParser2: true })),
  );

  // Run html with turned off decodeEntities
  describe(
    "(html, {decodeEntities: false})",
    testBody.bind(
      null,
      html.bind(null, { _useHtmlParser2: true, decodeEntities: false }),
    ),
  );

  describe("(xml)", () => {
    it("should render CDATA correctly", () => {
      const markup =
        "<a> <b> <![CDATA[ asdf&asdf ]]> <c/> <![CDATA[ asdf&asdf ]]> </b> </a>";
      expect(xml(markup)).toStrictEqual(markup);
    });

    it("should render the text children of a CDATA section", () => {
      const $ = load("<a><![CDATA[x < ]]></a>", { xml: true });
      const cdata = $("a").contents();

      cdata.append("<b>no</b><!--no-->y");
      expect(render($._root, { xmlMode: true })).toBe(
        "<a><![CDATA[x < y]]></a>",
      );

      cdata.empty();
      expect(render($._root, { xmlMode: true })).toBe("<a><![CDATA[]]></a>");
    });

    it('should append ="" to attributes with no value', () => {
      const markup = "<div dropdown-toggle>";
      expect(xml(markup)).toStrictEqual('<div dropdown-toggle=""/>');
    });

    it('should append ="" to boolean attributes with no value', () => {
      const markup = "<input disabled>";
      expect(xml(markup)).toStrictEqual('<input disabled=""/>');
    });

    it("should preserve XML prefixes on attributes", () => {
      const markup =
        '<div xmlns:ex="http://example.com/ns"><p ex:ample="attribute">text</p></div>';
      expect(xml(markup)).toStrictEqual(markup);
    });

    it("should preserve mixed-case XML elements and attributes", () => {
      const markup = '<svg viewBox="0 0 8 8"><radialGradient/></svg>';
      expect(xml(markup)).toStrictEqual(markup);
    });

    it("should encode entities in otherwise special tags", () => {
      expect(xml('<script>"<br/>"</script>')).toStrictEqual(
        "<script>&quot;<br/>&quot;</script>",
      );
    });

    it("should not encode entities if disabled", () => {
      const markup = '<script>"<br/>"</script>';
      expect(xml(markup, { decodeEntities: false })).toStrictEqual(markup);
    });

    it("should stringify non-string SVG attribute values before escaping", () => {
      const $ = load("<svg><rect/></svg>", { xmlMode: true }, true);
      const rect = $("rect")[0];

      (rect.attribs as Record<string, unknown>)["width"] = 42;
      (rect.attribs as Record<string, unknown>)["height"] = 24;

      expect(render($._root, { xmlMode: true })).toStrictEqual(
        '<svg><rect width="42" height="24"/></svg>',
      );
    });
  });
});

describe("(xml, {selfClosingTags: false})", () => {
  it("should render childless nodes with an explicit closing tag", () => {
    const markup = "<foo /><bar></bar>";
    expect(xml(markup, { selfClosingTags: false })).toStrictEqual(
      "<foo></foo><bar></bar>",
    );
  });

  it("should write an end tag for br", () => {
    expect(xml("<svg><br/></svg>", { selfClosingTags: false })).toStrictEqual(
      "<svg><br></br></svg>",
    );
  });
});

describe("(html, {selfClosingTags: true})", () => {
  it("should render <br /> tags correctly", () => {
    const markup = "<br />";
    expect(
      html(
        {
          _useHtmlParser2: true,
          decodeEntities: false,
          selfClosingTags: true,
        },
        markup,
      ),
    ).toStrictEqual(markup);
  });
});

describe("(html, {selfClosingTags: false})", () => {
  it("should render childless SVG nodes with an explicit closing tag", () => {
    const markup =
      '<svg><circle x="12" y="12"></circle><path d="123M"></path><polygon points="60,20 100,40 100,80 60,100 20,80 20,40"></polygon></svg>';
    expect(
      html(
        {
          _useHtmlParser2: true,
          decodeEntities: false,
          selfClosingTags: false,
        },
        markup,
      ),
    ).toStrictEqual(markup);
  });

  it("should not write an end tag for br in foreign content", () => {
    expect(
      html(
        { _useHtmlParser2: true, selfClosingTags: false },
        "<svg><g><br></g></svg>",
      ),
    ).toStrictEqual("<svg><g><br/></g></svg>");
  });
});

describe("MathML content", () => {
  it("should not treat foreignobject as an integration point", () => {
    const markup =
      "<math><foreignobject><style>&lt;p&gt;</style></foreignobject></math>";
    expect(render(load(markup, {}, false)._root)).toStrictEqual(markup);
  });

  it("should keep the namespace of a nested svg or math", () => {
    const markup =
      "<math><svg><foreignobject><style>&lt;p&gt;</style></foreignobject></svg></math>";
    expect(render(load(markup, {}, false)._root)).toStrictEqual(markup);

    // `<svg><math><lineargradient>` with lowercase names, as htmlparser2 gives them
    const svg = new Element("svg", {}, [
      new Element("math", {}, [new Element("lineargradient", {})]),
    ]);
    expect(render(svg)).toStrictEqual(
      "<svg><math><linearGradient/></math></svg>",
    );
  });

  it("should correct names in math entered again with xmlMode foreign", () => {
    // A tree built by htmlparser2, with lowercase names
    const $ = load(
      "<math><mtext><math><clippath></clippath><foreignobject><i></i></foreignobject></math></mtext></math>",
      { xml: { xmlMode: false } },
      false,
    );
    expect(render($("math")[0], { xmlMode: "foreign" })).toStrictEqual(
      "<math><mtext><math><clipPath/><foreignObject><i></i></foreignObject></math></mtext></math>",
    );
  });

  it.each([
    "<math><desc><style>&lt;p&gt;</style></desc></math>",
    "<svg><mi><style>&lt;p&gt;</style></mi></svg>",
    "<math><mi><mglyph><style>&lt;p&gt;</style></mglyph></mi></math>",
    '<math><annotation-xml><style>&lt;p&gt;</style></annotation-xml><annotation-xml encoding="Text/HTML"><style><p></style></annotation-xml><annotation-xml><svg><desc><style><p></style></desc></svg></annotation-xml></math>',
  ])(
    "should leave foreign content only at integration points of its namespace: %s",
    (markup) => {
      expect(render(load(markup, {}, false)._root)).toStrictEqual(markup);
    },
  );

  it("should decode the encoding of annotation-xml written unencoded", () => {
    const markup =
      '<math><annotation-xml encoding="text&#x2f;html"><i></i></annotation-xml></math>';
    expect(
      html({ _useHtmlParser2: true, decodeEntities: false }, markup),
    ).toStrictEqual(markup);
    // Written encoded, the parser reads the references literally
    expect(
      html(
        { _useHtmlParser2: true },
        '<math><annotation-xml encoding="text&amp;#x2f;html"><i></i></annotation-xml></math>',
      ),
    ).toBe(
      '<math><annotation-xml encoding="text&amp;#x2f;html"><i/></annotation-xml></math>',
    );
  });

  it("should treat every integration point as such with xmlMode foreign", () => {
    const markup = "<math><mtext><clippath></clippath></mtext></math>";
    const $ = load(markup, {}, false);
    expect(render($("math")[0], { xmlMode: "foreign" })).toStrictEqual(markup);
    expect(render($("clippath")[0], { xmlMode: "foreign" })).toStrictEqual(
      "<clippath></clippath>",
    );

    // Also after re-entering MathML, in a tree built by htmlparser2
    const nested =
      "<math><mtext><math><annotation-xml><mrow></mrow></annotation-xml></math></mtext></math>";
    const $nested = load(nested, { xml: { xmlMode: false } }, false);
    expect(render($nested("math")[0], { xmlMode: "foreign" })).toStrictEqual(
      nested,
    );
  });

  it("should read the attributes of an annotation-xml once per render", () => {
    const children = Array.from({ length: 50 }, () => new Element("i", {}));
    const annotation = new Element("annotation-xml", {}, children);
    for (const child of children) child.parent = annotation;
    let reads = 0;
    annotation.attribs = new Proxy(
      { encoding: "text/html" },
      {
        ownKeys(target) {
          reads++;
          return Reflect.ownKeys(target);
        },
      },
    );
    render(new Element("math", {}, [annotation]));
    expect(reads).toBeLessThanOrEqual(2);
  });

  it("should still adjust an htmlparser2 foreignobject while keeping its HTML children lowercase", () => {
    expect(
      html(
        { _useHtmlParser2: true },
        "<svg><foreignobject><lineargradient></lineargradient><svg><lineargradient></lineargradient></svg></foreignobject></svg>",
      ),
    ).toStrictEqual(
      "<svg><foreignObject><lineargradient></lineargradient><svg><linearGradient/></svg></foreignObject></svg>",
    );
  });

  it("should not write SVG element names that need no change", () => {
    const $ = load(
      "<svg><circle></circle></svg>",
      { xml: { xmlMode: false } },
      false,
    );
    Object.freeze($("circle")[0]);
    expect(render($._root)).toStrictEqual("<svg><circle/></svg>");
  });
});

function testBody(html: (input: string, options?: LoadingOptions) => string) {
  it("should render <br /> tags without a slash", () => {
    const markup = "<br />";
    expect(html(markup)).toStrictEqual("<br>");
  });

  it("should retain encoded HTML content within attributes", () => {
    const markup = '<hr class="cheerio &amp; node = happy parsing" />';
    expect(html(markup)).toStrictEqual(
      '<hr class="cheerio &amp; node = happy parsing">',
    );
  });

  it('should shorten the "checked" attribute when it contains the value "checked"', () => {
    const markup = "<input checked/>";
    expect(html(markup)).toStrictEqual("<input checked>");
  });

  it("should render empty attributes if asked for", () => {
    const markup = "<input checked/>";
    expect(html(markup, { emptyAttrs: true })).toStrictEqual(
      '<input checked="">',
    );
  });

  it('should not shorten the "name" attribute when it contains the value "name"', () => {
    const markup = '<input name="name"/>';
    expect(html(markup)).toStrictEqual('<input name="name">');
  });

  it('should not append ="" to attributes with no value', () => {
    const markup = "<div dropdown-toggle>";
    expect(html(markup)).toStrictEqual("<div dropdown-toggle></div>");
  });

  it("should render comments correctly", () => {
    const markup = "<!-- comment -->";
    expect(html(markup)).toStrictEqual("<!-- comment -->");
  });

  it("should render whitespace by default", () => {
    const markup =
      '<a href="./haha.html">hi</a> <a href="./blah.html">blah</a>';
    expect(html(markup)).toStrictEqual(markup);
  });

  it("should preserve multiple hyphens in data attributes", () => {
    const markup = '<div data-foo-bar-baz="value"></div>';
    expect(html(markup)).toStrictEqual('<div data-foo-bar-baz="value"></div>');
  });

  it("should not encode characters in script tag", () => {
    const markup = '<script>alert("hello world")</script>';
    expect(html(markup)).toStrictEqual(markup);
  });

  it("should not encode tags in script tag", () => {
    const markup = '<script>"<br>"</script>';
    expect(html(markup)).toStrictEqual(markup);
  });

  it("should not encode json data", () => {
    const markup =
      '<script>var json = {"simple_value": "value", "value_with_tokens": "&quot;here & \'there\'&quot;"};</script>';
    expect(html(markup)).toStrictEqual(markup);
  });

  it("should render childless SVG nodes with a closing slash in HTML mode", () => {
    const markup =
      '<svg><circle x="12" y="12"/><path d="123M"/><polygon points="60,20 100,40 100,80 60,100 20,80 20,40"/></svg>';
    expect(html(markup)).toStrictEqual(markup);
  });

  it("should render childless MathML nodes with a closing slash in HTML mode", () => {
    const markup = "<math><infinity/></math>";
    expect(html(markup)).toStrictEqual(markup);
  });

  it("should allow SVG elements to have children", () => {
    const markup =
      '<svg><circle cx="12" r="12"><title>dot</title></circle></svg>';
    expect(html(markup)).toStrictEqual(markup);
  });

  it("should not include extra whitespace in SVG self-closed elements", () => {
    const markup = '<svg><image href="x.png"/>     </svg>';
    expect(html(markup)).toStrictEqual(markup);
  });

  it("should fix-up bad nesting in SVG in HTML mode", () => {
    const markup = '<svg><g><image href="x.png"></svg>';
    expect(html(markup)).toStrictEqual(
      '<svg><g><image href="x.png"/></g></svg>',
    );
  });

  it("should preserve XML prefixed attributes on inline SVG nodes in HTML mode", () => {
    const markup =
      '<svg><text id="t" xml:lang="fr">Bonjour</text><use xlink:href="#t"/></svg>';
    expect(html(markup)).toStrictEqual(markup);
  });

  it("should handle mixed-case SVG content in HTML mode", () => {
    const markup = '<svg viewBox="0 0 8 8"><radialGradient/></svg>';
    expect(html(markup)).toStrictEqual(markup);
  });

  it("should render HTML content in SVG foreignObject in HTML mode", () => {
    const markup =
      '<svg><foreignObject requiredFeatures=""><img src="test.png" viewbox>text<svg viewBox="0 0 8 8"><circle r="3"/></svg></foreignObject></svg>';
    expect(html(markup)).toStrictEqual(markup);
  });

  it("should render iframe nodes with a closing tag in HTML mode", () => {
    const markup = '<iframe src="test"></iframe>';
    expect(html(markup)).toStrictEqual(markup);
  });

  it("should encode double quotes in attribute", () => {
    const markup = `<img src="/" alt='title" onerror="alert(1)" label="x'>`;
    expect(html(markup)).toStrictEqual(
      '<img src="/" alt="title&quot; onerror=&quot;alert(1)&quot; label=&quot;x">',
    );
  });
}

describe("deeply nested DOMs", () => {
  it.each([
    ["HTML", "<div>", "</div>", false, 12_000],
    ["HTML with siblings", "<div>", "</div><br>", false, 12_000],
    ["XML with siblings", "<node>", "</node><empty/>", true, 12_000],
    [
      "foreign content with siblings",
      "<section><svg><foreignObject><div>",
      "</div><br></foreignObject><path/></svg><hr></section>",
      false,
      3000,
    ],
  ] as const)("should serialize deep %s", (_, open, close, xmlMode, depth) => {
    const markup = `${open.repeat(depth)}a &amp; b${close.repeat(depth)}`;
    const $ = load(markup, {
      _useHtmlParser2: true,
      xmlMode,
    } as CheerioOptions);
    expect(render($._root, { xmlMode })).toBe(markup);
  });

  it("should serialize deeply nested document nodes", () => {
    let root = new Document([new Text("text")]);
    for (let depth = 0; depth < 100_000; depth++) {
      root = new Document([root]);
    }
    expect(render(root)).toBe("text");
  });
});
