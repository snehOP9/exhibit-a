import Screen from "@/components/docket";
export const revalidate = 60;
export const metadata = {
  title: "Hall of Cases",
  description: "EXHIBIT A · Hall of Cases · A courtroom for black-box models",
  alternates: { canonical: "/hall" },
  openGraph: { title: "Hall of Cases · EXHIBIT A" },
};
export default async function Page() {
  return <Screen hall />;
}
