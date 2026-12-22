import Screen from "@/components/trial";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Trial room",
  description: "EXHIBIT A · Trial room · A courtroom for black-box models",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; trialId: string }>;
}) {
  const p = await params;
  return <Screen id={p.id} trial={p.trialId} />;
}
