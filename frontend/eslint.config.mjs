import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Vendored MediaPipe: third-party build output, not ours to lint.
    "public/mediapipe/**",
  ]),
  {
    // Playwright names its fixture callback `use`, which the React plugin reads
    // as a hook called outside a component. Tests contain no React at all, so
    // the rule has nothing to protect here.
    files: ["tests/**/*.ts", "tests/**/*.tsx", "playwright.config.ts"],
    rules: {
      "react-hooks/rules-of-hooks": "off",
    },
  },
]);

export default eslintConfig;
