import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";
const config = [
  ...next,
  ...ts,
  {
    rules: {
      "react/no-danger": "error",
      "@typescript-eslint/no-explicit-any": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/refs": "off",
      "react/no-unescaped-entities": "off",
    },
  },
  { ignores: [".next/**", "lib/openapi.ts", "lib/schema.ts", "next-env.d.ts"] },
];
export default config;
