import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.tsx", "./components/**/*.tsx"],
  theme: {
    extend: {
      colors: Object.fromEntries(
        "bg surface-1 surface-2 surface-3 border-1 border-2 text-1 text-2 text-3 accent accent-ink accent-soft upheld overturned inconclusive warning danger success focus-ring"
          .split(" ")
          .map((k) => [k, "var(--" + k + ")"]),
      ),
    },
  },
  corePlugins: { preflight: false },
} satisfies Config;
