import Screen from "@/components/appeal";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "File appeal",
  description: "EXHIBIT A · File appeal · A courtroom for black-box models",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = await params;
  return <Screen id={p.id} />;
}
