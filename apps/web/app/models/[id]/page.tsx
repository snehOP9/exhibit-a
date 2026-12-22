import { Detail } from "@/components/models";
export const revalidate = 300;
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return {
    title: "Model card",
    description: "Model performance and training limitations",
    alternates: { canonical: "/models/" + (await params).id },
    openGraph: { title: "Model card · EXHIBIT A" },
  };
}
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = await params;
  return <Detail id={p.id} />;
}
