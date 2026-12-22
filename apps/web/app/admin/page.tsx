import Screen from "@/components/admin";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Administration",
  description: "EXHIBIT A · Administration · A courtroom for black-box models",
  robots: { index: false, follow: false },
};
export default async function Page() {
  return <Screen area="overview" />;
}
