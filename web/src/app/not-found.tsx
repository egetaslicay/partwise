import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card" style={{ maxWidth: 420 }}>
      <h1>Not found</h1>
      <p className="muted">That part, assembly or change request doesn&apos;t exist (or was deleted).</p>
      <Link className="btn" href="/">
        Back to programs
      </Link>
    </div>
  );
}
