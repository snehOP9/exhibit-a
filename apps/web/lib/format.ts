export const pretty = (s: unknown) =>
  String(s ?? "Unavailable")
    .replaceAll("_", " ")
    .replace(/^./, (c) => c.toUpperCase());
export const pct = (n: number | null | undefined) =>
  n == null ? "Unavailable" : (100 * n).toFixed(1) + "%";
export const num = (n: number) =>
  n.toLocaleString("en-IN", { maximumFractionDigits: 3 });
export const date = (s: string) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    hour12: false,
    timeZone: "Asia/Kolkata",
  }).format(new Date(s)) + " IST";
export const display = (k: string, x: unknown) =>
  typeof x === "number"
    ? (["annual_income", "existing_debt", "loan_amount"].includes(k)
        ? "₹"
        : "") + num(x)
    : pretty(x);
export const signed = (x: number) =>
  (x > 0 ? "+" : "") + x.toFixed(3).replace("-", "−");
export const names = ["Prosecutor", "Defense", "Expert Witness", "Judge"];
export const stages = [
  "intake",
  "ruling",
  "prosecution",
  "defense",
  "expert",
  "judge",
];
export const roles = [
  "Finds the smallest realistic changes that would flip the ruling. If none exist, says so.",
  "Explains the ruling with SHAP and LIME, then checks whether the two explanations agree.",
  "Flips sensitive attributes one at a time and audits fairness among similar applicants.",
  "Applies published rules and returns UPHELD, OVERTURNED, or INCONCLUSIVE. The rules are public.",
];
