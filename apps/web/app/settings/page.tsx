import Screen from "@/components/account";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Settings",
  description: "EXHIBIT A · Settings · A courtroom for black-box models",
  robots: { index: false, follow: false },
};
export default async function Page() {
  return <Screen />;
}
