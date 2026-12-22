import { Verify } from "@/components/account";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Verify link",
  description: "EXHIBIT A · Verify link · A courtroom for black-box models",
  robots: { index: false, follow: false },
};
export default async function Page() {
  return <Verify />;
}
