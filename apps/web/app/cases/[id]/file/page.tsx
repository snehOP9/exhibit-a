import { CaseFile } from "@/components/trial";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Case File",
  description: "EXHIBIT A · Case File · A courtroom for black-box models",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = await params;
  return <CaseFile id={p.id} />;
}
