import fs from "node:fs";
import { parse } from "yaml";
const read = (key: string) =>
  parse(fs.readFileSync("../../config/" + key + ".yaml", "utf8"));
const fields = read("feature_schema");
const generated = fields
  .map(
    (f: Record<string, any>) =>
      f.name +
      ":" +
      (f.categories.length
        ? "z.union([" +
          f.categories
            .map((k: string | number) => "z.literal(" + JSON.stringify(k) + ")")
            .join(",") +
          "])"
        : "z.number().min(" +
          f.min +
          ").max(" +
          f.max +
          ")" +
          (f.type === "int" ? ".int()" : ".multipleOf(0.1)")),
  )
  .join(",\n");
fs.writeFileSync(
  "lib/schema.ts",
  "import {z} from 'zod'\nexport const profile=z.strictObject({" +
    generated +
    "})\nexport type Profile=z.infer<typeof profile>\n",
);
fs.writeFileSync(
  "lib/config.ts",
  "export const fields=" +
    JSON.stringify(fields, null, 2) +
    "\nexport const rules=" +
    JSON.stringify(read("rules"), null, 2) +
    "\nexport const limits=" +
    JSON.stringify(read("plausibility")) +
    "\nexport const generator=" +
    JSON.stringify(read("generator")) +
    "\n",
);
