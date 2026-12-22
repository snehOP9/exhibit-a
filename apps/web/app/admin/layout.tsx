import { cookies } from "next/headers";
import { redirect } from "next/navigation";
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jar = await cookies();
  const res = await fetch(
    (process.env.API_ORIGIN || "http://127.0.0.1:8000") + "/api/v1/auth/me",
    { headers: { cookie: jar.toString() }, cache: "no-store" },
  );
  if (!res.ok || (await res.json()).user?.role !== "admin") redirect("/signin");
  return children;
}
