import { defineConfig } from "oxfmt";

// oxlint-disable-next-line import/no-default-export -- Oxfmt reads the default export.
export default defineConfig({
  printWidth: 80,
  tabWidth: 2,
  sortImports: true,
  sortPackageJson: true,
});
