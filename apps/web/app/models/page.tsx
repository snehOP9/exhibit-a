import Screen from "@/components/models";
export const revalidate = 300;
export const metadata = {
  title: "Model registry",
  description: "EXHIBIT A · Model registry · A courtroom for black-box models",
  alternates: { canonical: "/models" },
  openGraph: { title: "Model registry · EXHIBIT A" },
};
export default async function Page() {
  return <Screen />;
}
