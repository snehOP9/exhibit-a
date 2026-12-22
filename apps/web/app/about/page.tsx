import { Reading } from "@/components/method";
export const revalidate = 86400;
export const metadata = {
  title: "about",
  description: "EXHIBIT A · about · A courtroom for black-box models",
  alternates: { canonical: "/about" },
  openGraph: { title: "about · EXHIBIT A" },
};
export default async function Page() {
  return <Reading name="about" />;
}
