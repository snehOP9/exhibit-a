import { Reading } from "@/components/method";
export const revalidate = 86400;
export const metadata = {
  title: "grievance",
  description: "EXHIBIT A · grievance · A courtroom for black-box models",
  alternates: { canonical: "/grievance" },
  openGraph: { title: "grievance · EXHIBIT A" },
};
export default async function Page() {
  return <Reading name="grievance" />;
}
