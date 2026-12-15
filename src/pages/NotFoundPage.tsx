import { Link } from "react-router-dom";
import { IconArrowLeft, IconBottle } from "../components/icons";

export function NotFoundPage() {
  return (
    <div className="welcome-shell">
      <div className="welcome-card">
        <div className="empty-icon" aria-hidden="true">
          <IconBottle size={28} />
        </div>
        <span className="eyebrow">404 • HALAMAN TIDAK DITEMUKAN</span>
        <h1>HALAMAN TIDAK TERSEDIA</h1>
        <p className="muted">Alamat yang Anda buka belum tersedia di Sampaharu Coffee.</p>
        <div className="hero-actions center-actions" style={{ marginTop: 24 }}>
          <Link to="/" className="btn btn-primary">
            <IconArrowLeft size={15} />
            <span>Ke Beranda Customer</span>
          </Link>
          <Link to="/owner" className="btn btn-outline-pill">
            Ke Dashboard Owner
          </Link>
        </div>
      </div>
    </div>
  );
}
