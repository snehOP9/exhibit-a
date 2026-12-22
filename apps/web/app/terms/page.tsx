import { Reading } from "@/components/method";
export const revalidate = 86400;
export const metadata = {
  title: "terms",
  description: "EXHIBIT A · terms · A courtroom for black-box models",
  alternates: { canonical: "/terms" },
  openGraph: { title: "terms · EXHIBIT A" },
};
export default async function Page() {
  return <Reading name="terms" />;
}
