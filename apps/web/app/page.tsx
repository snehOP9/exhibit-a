import Landing from "@/components/landing";
import fs from "node:fs";
import path from "node:path";
import { headers } from "next/headers";
export const revalidate = 86400;
export const metadata = { alternates: { canonical: "/" } };
export default async function Home() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const file = path.join(process.cwd(), "public/recording.json");
  const data = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : null;
  const recording = data
    ? {
        number: data.number,
        date: data.created_at,
        events: data.events.map(
          (e: {
            seq: number;
            type: string;
            stage: string;
            payload: Record<string, unknown>;
          }) => ({
            seq: e.seq,
            type: e.type,
            stage: e.stage,
            text: e.payload.text,
            ...(e.type === "stage.completed" && e.stage === "ruling"
              ? { ruling: e.payload.output_summary }
              : {}),
            verdict: e.payload.verdict,
          }),
        ),
      }
    : null;
  return (
    <>
      <script type="application/ld+json" nonce={nonce}>
        {JSON.stringify({
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "EXHIBIT A",
          description: "A courtroom for black-box models",
          applicationCategory: "EducationalApplication",
          offers: { "@type": "Offer", price: 0, priceCurrency: "INR" },
        })}
      </script>
      <Landing recording={recording} />
    </>
  );
}
