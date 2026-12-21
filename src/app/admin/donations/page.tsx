import { AdminGuard } from "@/components/admin/admin-guard";
import { DonationManager } from "@/components/admin/donation-manager";

export default function AdminDonationsPage() {
  return (
    <AdminGuard>
      <section className="page-shell">
        <p className="eyebrow">Administration</p>
        <h1 className="page-title">Donasi Crypto</h1>
        <p className="page-lead">
          Kelola alamat wallet crypto yang ditampilkan pada bagian donasi di halaman Home pengunjung.
        </p>
        <DonationManager />
      </section>
    </AdminGuard>
  );
}
