"use client";
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <h1>EXHIBIT A is unavailable</h1>
        <button onClick={reset}>Retry</button>
      </body>
    </html>
  );
}
