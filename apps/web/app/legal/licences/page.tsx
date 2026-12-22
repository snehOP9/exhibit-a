import { Reading } from "@/components/method";
export const revalidate = 86400;
export const metadata = {
  title: "legal/licences",
  description: "EXHIBIT A · legal/licences · A courtroom for black-box models",
  alternates: { canonical: "/legal/licences" },
  openGraph: { title: "legal/licences · EXHIBIT A" },
};
export default async function Page() {
  return <Reading name="licences" />;
}
