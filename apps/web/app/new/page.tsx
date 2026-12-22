import Screen from "@/components/wizard";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "New trial",
  description: "EXHIBIT A · New trial · A courtroom for black-box models",
  robots: { index: false, follow: false },
};
export default async function Page() {
  return <Screen />;
}
