import { Reading } from "@/components/method";
export const revalidate = 86400;
export const metadata = {
  title: "500",
  description: "EXHIBIT A · 500 · A courtroom for black-box models",
  alternates: { canonical: "/500" },
  openGraph: { title: "500 · EXHIBIT A" },
};
export default async function Page() {
  return <Reading name="500" />;
}
