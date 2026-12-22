import Link from "next/link";
export default function Missing() {
  return (
    <section>
      <small>[404] / EXHIBIT A</small>
      <h1>Record not found</h1>
      <p>This address is unavailable or the record is private.</p>
      <Link className="btn" href="/">
        Return home
      </Link>
    </section>
  );
}
