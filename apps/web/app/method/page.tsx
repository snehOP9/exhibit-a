import Screen from "@/components/method";
export const revalidate = 86400;
export const metadata = {
  title: "Method",
  description: "EXHIBIT A · Method · A courtroom for black-box models",
  alternates: { canonical: "/method" },
  openGraph: { title: "Method · EXHIBIT A" },
};
export default async function Page() {
  return <Screen />;
}
