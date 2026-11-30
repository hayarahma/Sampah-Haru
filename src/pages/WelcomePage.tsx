import { Link } from "react-router-dom";

export function WelcomePage() {
  return (
    <div className="welcome-shell">
      <div className="welcome-card">
        <div className="eyebrow">Selamat datang di Sampaharu Coffee</div>
        <h1>Pilih cara Anda menikmati Sampaharu</h1>
        <p className="muted">
          Pesan minuman favorit sebagai pelanggan, atau kelola bisnis sebagai pemilik outlet.
        </p>
        <div className="role-grid">
          <div className="role-card">
            <span className="badge badge-neutral">Customer</span>
            <h3>Mesan dengan Mudah</h3>
            <p className="muted small">
              Lihat menu, pilih kustomisasi, checkout, dan pantau status pesanan.
            </p>
            <Link to="/" className="btn btn-primary">
              Masuk sebagai Customer
            </Link>
          </div>
          <div className="role-card">
            <span className="badge badge-info">Owner</span>
            <h3>Kelola Bisnis Outlet</h3>
            <p className="muted small">
              Pantau penjualan, resep, stok bahan baku, dan riwayat transaksi.
            </p>
            <Link to="/owner/login" className="btn">
              Masuk sebagai Owner
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
