import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      ".next-prod/**", // production test build (npm run prod:test)
      ".next-deploy/**", // local test of the deployment build (Postgres; docs/DEPLOY.md)
      "out/**",
      "build/**",
      "next-env.d.ts",
    ],
  },
  {
    // End-to-end tests are plain Node CommonJS scripts.
    files: ["tests/**/*.cjs", "scripts/**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
];

export default eslintConfig;
