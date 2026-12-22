"use client";
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section>
      <h1>Record unavailable</h1>
      <p>Try loading the page again. {error.digest}</p>
      <button onClick={reset}>Retry</button> <a href="/docket">Docket</a>
    </section>
  );
}
