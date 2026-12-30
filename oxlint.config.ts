import { builtinModules } from "node:module";

import { defineConfig } from "oxlint";

import manifest from "./package.json" with { type: "json" };

const dependencyGroups: {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
} = manifest;
const publishedImports = [
  "**",
  "!./**",
  "!../**",
  ...[
    manifest.name,
    ...Object.keys({
      ...dependencyGroups.dependencies,
      ...dependencyGroups.optionalDependencies,
      ...dependencyGroups.peerDependencies,
    }),
  ].map((name) => `!${name}{,/**}`),
];
const toolingImports = [
  ...publishedImports,
  "!node:*{,/**}",
  ...[
    ...builtinModules,
    ...Object.keys(dependencyGroups.devDependencies ?? {}),
  ].map((name) => `!${name}{,/**}`),
];

/**
 * Rules turned off (each group says why they do not fit this code).
 *
 * @param rules - The names of the rules.
 * @returns The rules, each turned off.
 */
function off(...rules: readonly string[]): Record<string, "off"> {
  return Object.fromEntries(rules.map((rule) => [rule, "off"]));
}

export default defineConfig({
  plugins: [
    "eslint",
    "typescript",
    "unicorn",
    "oxc",
    "import",
    "jsdoc",
    "node",
    "promise",
    "vitest",
  ],
  // Enable these categories broadly and opt in to restriction rules individually.
  categories: {
    correctness: "error",
    suspicious: "error",
    pedantic: "error",
    perf: "error",
    style: "error",
  },
  options: { typeAware: true, reportUnusedDisableDirectives: "error" },
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            group: toolingImports,
            message:
              "Declare tooling dependencies in package.json before importing them.",
          },
        ],
      },
    ],
    eqeqeq: ["error", "smart"],
    "one-var": ["error", "never"],
    "func-style": ["error", "declaration", { allowTypeAnnotation: true }],
    // In a module, a function declared in a block is scoped to that block.
    "no-inner-declarations": [
      "error",
      "functions",
      { blockScopedFunctions: "allow" },
    ],
    "prefer-arrow-callback": ["error", { allowNamedFunctions: true }],
    "prefer-destructuring": ["error", { object: true, array: false }],
    "capitalized-comments": [
      "error",
      "always",
      // (Lines continuing a comment continue its sentence.)
      { ignorePattern: "oxfmt-ignore", ignoreConsecutiveComments: true },
    ],
    yoda: ["error", "never"],
    curly: ["error", "multi-line"],
    "no-unused-vars": [
      "error",
      { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
    ],
    "no-labels": "error",
    // Lengths and indices are compared with 0 and 1.
    "no-magic-numbers": ["error", { ignore: [0, 1] }],
    "no-underscore-dangle": "error",
    "unicorn/numeric-separators-style": [
      "error",
      { hexadecimal: { onlyIfContainsSeparator: true } },
    ],
    "typescript/explicit-member-accessibility": [
      "error",
      { accessibility: "no-public" },
    ],
    "typescript/explicit-function-return-type": [
      "error",
      { allowExpressions: true },
    ],
    "typescript/no-confusing-void-expression": [
      "error",
      { ignoreArrowShorthand: true },
    ],
    // The render loop runs `while (true)` until its stack of siblings is empty.
    "typescript/no-unnecessary-condition": [
      "error",
      { allowConstantLoopConditions: "only-allowed-literals" },
    ],
    "typescript/switch-exhaustiveness-check": [
      "error",
      { considerDefaultExhaustiveForUnions: true },
    ],
    "vitest/consistent-test-filename": [
      "error",
      { pattern: String.raw`\.(?:spec|bench)\.ts$` },
    ],
    "vitest/consistent-test-it": ["error", { fn: "it" }],
    // `testBody` declares the HTML tests for each parser setting.
    "vitest/require-hook": ["error", { allowedFunctionCalls: ["testBody"] }],

    // Opt in to individual restriction rules.
    "class-methods-use-this": ["error", { ignoreOverrideMethods: true }],
    complexity: "error",
    "import/no-default-export": "error",
    "import/no-relative-parent-imports": "error",
    "no-bitwise": "error",
    "oxc/no-const-enum": "error",
    "typescript/non-nullable-type-assertion-style": "error",
    "typescript/promise-function-async": "error",
    "no-alert": "error",
    "no-console": "error",
    "no-div-regex": "error",
    "no-empty": "error",
    "no-empty-function": "error",
    "no-implicit-globals": "error",
    "no-proto": "error",
    "no-regex-spaces": "error",
    "no-restricted-globals": "error",
    "no-restricted-properties": "error",
    "no-sequences": "error",
    "no-var": "error",
    "no-void": "error",
    "unicode-bom": "error",
    "import/extensions": "error",
    "import/no-amd": "error",
    "import/no-commonjs": "error",
    "import/no-cycle": "error",
    "import/no-dynamic-require": "error",
    "import/no-webpack-loader-syntax": "error",
    "import/unambiguous": "error",
    "jsdoc/check-access": "error",
    "jsdoc/empty-tags": "error",
    "node/handle-callback-err": "error",
    "node/no-new-require": "error",
    "node/no-path-concat": "error",
    "node/no-process-env": "error",
    "oxc/bad-bitwise-operator": "error",
    "oxc/no-barrel-file": "error",
    "promise/catch-or-return": "error",
    "promise/spec-only": "error",
    "typescript/explicit-module-boundary-types": "error",
    "typescript/no-dynamic-delete": "error",
    "typescript/no-empty-object-type": "error",
    "typescript/no-explicit-any": "error",
    "typescript/no-import-type-side-effects": "error",
    "typescript/no-invalid-void-type": "error",
    "typescript/no-namespace": "error",
    "typescript/no-non-null-assertion": "error",
    "typescript/no-require-imports": "error",
    "typescript/no-restricted-types": "error",
    "typescript/no-var-requires": "error",
    "typescript/prefer-literal-enum-member": "error",
    "typescript/use-unknown-in-catch-callback-variable": "error",
    "unicorn/import-style": "error",
    "unicorn/no-abusive-eslint-disable": "error",
    "unicorn/no-anonymous-default-export": "error",
    "unicorn/no-array-for-each": "error",
    "unicorn/no-array-reduce": ["error", { allowSimpleOperations: true }],
    "unicorn/no-document-cookie": "error",
    "unicorn/no-length-as-slice-end": "error",
    "unicorn/no-magic-array-flat-depth": "error",
    "unicorn/no-process-exit": "error",
    "unicorn/no-useless-iterator-to-array": "error",
    "unicorn/prefer-modern-math-apis": "error",
    "unicorn/prefer-module": "error",
    "unicorn/prefer-node-protocol": "error",
    "unicorn/prefer-number-properties": "error",
    // Not default-case: switch-exhaustiveness-check finds missing cases only in a switch without a default.
    // Not no-eq-null: eqeqeq's "smart" allows `== null`.
    "no-param-reassign": "error",
    // Not no-undefined: `undefined` marks what is not set (6).
    // Helpers are declared below the functions that call them.
    "no-use-before-define": ["error", { functions: false }],
    // Not no-plusplus, oxc/no-async-await, oxc/no-optional-chaining, oxc/no-rest-spread-properties: they forbid syntax ES2022 has.
    // Not vitest/require-test-timeout: the default timeout fits every test (73).

    // Nursery rules: their checks may still change.
    "import/export": "error",
    "import/named": "error",
    "no-unreachable-loop": "error",
    "no-useless-assignment": "error",
    "promise/no-return-in-finally": "error",
    "typescript/prefer-optional-chain": "error",

    // Optional flags in the options default to off.
    "typescript/strict-boolean-expressions": [
      "error",
      { allowNullableBoolean: true },
    ],
    "import/consistent-type-specifier-style": [
      "error",
      "prefer-top-level-if-only-type-imports",
    ],
    "vitest/prefer-expect-assertions": [
      "error",
      { onlyFunctionsWithAsyncKeyword: true },
    ],
    // Today's deepest nesting and longest parameter list.
    "max-depth": ["error", 6],
    "max-params": ["error", 4],
    // Functions over 21 statements document their exception at the declaration.
    "max-statements": ["error", 21],
    // Files over 500 lines need a strong reason.
    "max-lines": [
      "error",
      { max: 500, skipBlankLines: true, skipComments: true },
    ],
    // Attribute values set by hand may be null, and `bind` takes `null` as `this` (5).
    ...off("unicorn/no-null"),
    // Contradicts unicorn/prefer-ternary.
    ...off("no-ternary"),
    // The `u` flag changes nothing for the only expression, which matches ASCII strings.
    ...off("require-unicode-regexp"),
    // On for published files below. Tests and configuration run in Node.
    ...off("import/no-nodejs-modules"),
    // Use the type-aware rule so returning an existing promise also counts.
    "require-await": "off",
    "typescript/require-await": "error",
    ...off(
      // Oxfmt sorts imports.
      "sort-imports",
      // The public API is named exports, declared where they are defined.
      "import/no-named-export",
      "import/group-exports",
    ),
    ...off(
      // TypeScript has the types, and JSDoc copies of them would go stale.
      "jsdoc/require-param-type",
      "jsdoc/require-returns-type",
      // Would change the published types.
      "typescript/prefer-readonly-parameter-types",
    ),
    ...off(
      // Contradicts vitest/prefer-importing-vitest-globals.
      "vitest/no-importing-vitest-globals",
      // Contradicts vitest/require-hook.
      "vitest/no-hooks",
      // Contradicts vitest/valid-title, which rejects a function as a title.
      "vitest/prefer-describe-function-title",
      // Contradict vitest/prefer-strict-boolean-matchers.
      "vitest/prefer-to-be-truthy",
      "vitest/prefer-to-be-falsy",
    ),
  },
  overrides: [
    {
      // The published serializer also runs in browsers, and `require()` cannot load a module with top-level await.
      files: ["src/**/*.ts"],
      excludeFiles: ["**/*.spec.ts", "**/*.bench.ts"],
      rules: {
        "import/no-nodejs-modules": "error",
        "node/no-top-level-await": "error",
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: publishedImports,
                message:
                  "Published source may only import runtime dependencies.",
              },
            ],
          },
        ],
      },
    },
    {
      files: ["src/index.ts"],
      rules: {
        // `continue siblings` goes on with the next sibling from inside the render loop's switch.
        "no-labels": ["error", { allowLoop: true }],
        ...off(
          // Traversal advances its current arguments and skips completed nodes (7 and 6).
          "no-param-reassign",
          "no-continue",
          // Parent nodes are read as elements, for their name (3).
          "typescript/no-unsafe-type-assertion",
          // `let x = undefined` would contradict unicorn/no-useless-undefined (2).
          "init-declarations",
        ),
      },
    },
    {
      files: ["src/index.ts", "src/writers.ts"],
      rules: off(
        // Object literals list their fields in the order of their types (13).
        "sort-keys",
        // Exported declarations sit next to the helpers and types they use (7).
        "import/exports-last",
      ),
    },
    {
      files: ["**/*.spec.ts", "**/*.bench.ts"],
      rules: {
        // Cheerio exposes the parsed document as _root.
        "no-underscore-dangle": ["error", { allow: ["_root"] }],
        // Cheerio uses $, and callback placeholders use _.
        "id-length": ["error", { exceptions: ["$", "_"] }],
        // The table of nested documents has five columns.
        "max-params": ["error", 5],
        ...off(
          // Tests and benchmarks render documents that cheerio builds with its own copy of domhandler (35).
          "typescript/no-unsafe-class-instance-assignment",
          // Depths, sizes and counts are literals (20).
          "no-magic-numbers",
          // Statement counts and lengths of test suites say little.
          "max-statements",
          "max-lines-per-function",
        ),
      },
    },
    {
      files: ["src/index.spec.ts"],
      // The deprecated options still work, so the tests use them (15).
      rules: off("typescript/no-deprecated"),
    },
    {
      files: ["**/*.bench.ts"],
      // Benchmarks measure and assert nothing (15).
      rules: off("vitest/prefer-expect-assertions"),
    },
    {
      files: ["*.config.ts"],
      rules: off(
        // Rules and options are grouped by topic, not sorted.
        "sort-keys",
        // Oxlint and oxfmt read the default export.
        "import/no-default-export",
        // Limits are literals.
        "no-magic-numbers",
      ),
    },
  ],
});
