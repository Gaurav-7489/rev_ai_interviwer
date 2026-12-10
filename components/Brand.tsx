import Link from "next/link";

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="AI HR home">
      <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
      <span>AI<span className="brand-accent">HR</span></span>
    </Link>
  );
}
