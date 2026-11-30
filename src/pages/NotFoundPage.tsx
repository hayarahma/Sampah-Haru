import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <div className="welcome-shell">
      <div className="welcome-card">
        <h1>Halaman tidak ditemukan</h1>
        <p className="muted">Alamat ini belum tersedia dalam prototype.</p>
        <div className="row" style={{ justifyContent: "center", marginTop: 24 }}>
          <Link to="/" className="btn btn-primary">
            Ke Beranda Customer
          </Link>
          <Link to="/owner" className="btn">
            Ke Dashboard Owner
          </Link>
        </div>
      </div>
    </div>
  );
}
