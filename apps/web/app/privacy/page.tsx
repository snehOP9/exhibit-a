import { Reading } from "@/components/method";
export const revalidate = 86400;
export const metadata = {
  title: "privacy",
  description: "EXHIBIT A · privacy · A courtroom for black-box models",
  alternates: { canonical: "/privacy" },
  openGraph: { title: "privacy · EXHIBIT A" },
};
export default async function Page() {
  return <Reading name="privacy" />;
}
