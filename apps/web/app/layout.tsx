import type { Metadata, Viewport } from "next";
import "@/styles/globals.css";
import "@/styles/workspace.css";
import Shell from "@/components/shell";
import { Suspense } from "react";
import { headers } from "next/headers";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.FRONTEND_ORIGIN || "http://localhost:3000"),
  title: {
    default: "EXHIBIT A — A courtroom for black-box models",
    template: "%s · EXHIBIT A",
  },
  description:
    "Put a synthetic lending decision on trial. Examine recourse, attribution, fairness and uncertainty.",
  icons: { icon: "/mark.svg", apple: "/180.png" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link
          rel="preload"
          href="/fonts/archivo-latin-standard-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <script nonce={nonce}>
          {`try{let d=document.documentElement,p=JSON.parse(localStorage.exhibit||'{}');d.dataset.theme=p.theme==='system'?(matchMedia('(prefers-color-scheme:light)').matches?'light':'dark'):p.theme||'dark';d.dataset.motion=p.motion||'system';d.dataset.density=p.density||'comfortable';d.lang=p.lang||'en'}catch{}`}
        </script>
      </head>
      <body>
        <Shell version={process.env.VERSION || "local"}>
          <Suspense fallback={<p role="status">Loading record…</p>}>
            {children}
          </Suspense>
        </Shell>
      </body>
    </html>
  );
}
