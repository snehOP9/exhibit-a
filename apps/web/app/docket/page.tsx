import Screen from "@/components/docket";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Docket",
  description: "EXHIBIT A · Docket · A courtroom for black-box models",
  robots: { index: false, follow: false },
};
export default async function Page() {
  return <Screen />;
}
