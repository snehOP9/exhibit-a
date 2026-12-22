import { Shared } from "@/components/share";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return {
    robots: { index: false },
    title: "Shared case",
    openGraph: { images: ["/api/og/" + (await params).slug] },
  };
}
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const p = await params;
  return <Shared slug={p.slug} />;
}
