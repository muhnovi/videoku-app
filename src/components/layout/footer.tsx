import Link from "next/link";

export function Footer() {
  return (
    <footer className="site-footer">
      <div><Link href="/" className="brand"><span>V</span>videoku</Link><p>Every useful moment, saved.</p></div>
      <div className="footer-links"><Link href="/folder">Folders</Link><Link href="/profile">Profile</Link></div>
      <small>© 2026 Videoku</small>
    </footer>
  );
}
