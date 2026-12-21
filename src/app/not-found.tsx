import Link from "next/link";

export default function NotFound() {
  return (
    <section className="page-shell not-found-shell">
      <p className="eyebrow">404 · Halaman tidak ditemukan</p>
      <h1 className="page-title">Alamat ini tidak tersedia</h1>
      <p className="page-lead">Halaman yang Anda cari mungkin dipindahkan atau sudah tidak ada.</p>
      <div className="not-found-actions">
        <Link className="secondary-button" href="/">Kembali ke folder</Link>
      </div>
    </section>
  );
}
