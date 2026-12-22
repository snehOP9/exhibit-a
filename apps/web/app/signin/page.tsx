import { Signin } from "@/components/account";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Sign in",
  description: "EXHIBIT A · Sign in · A courtroom for black-box models",
  robots: { index: false, follow: false },
};
export default async function Page() {
  return <Signin />;
}
