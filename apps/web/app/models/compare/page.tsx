import { Compare } from "@/components/models";
export const revalidate = 300;
export const metadata = {
  title: "Model comparison",
  description:
    "EXHIBIT A · Model comparison · A courtroom for black-box models",
  alternates: { canonical: "/models/compare" },
  openGraph: { title: "Model comparison · EXHIBIT A" },
};
export default async function Page() {
  return <Compare />;
}
