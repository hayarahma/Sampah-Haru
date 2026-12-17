import { Link, useLocation } from "react-router-dom";

export function OwnerPendingApprovalPage() {
  const location = useLocation();
  const submittedEmail = (location.state as { email?: string } | null)?.email || "";

  return (
    <div className="owner-auth-page">
      <div className="card login-card owner-auth-card">
        <div className="owner-auth-brand">
          <div className="owner-auth-logo" aria-hidden="true">⏳</div>
          <div>
            <span className="eyebrow">Sampaharu Coffee • Owner Portal</span>
            <h1>Pendaftaran Menunggu Persetujuan</h1>
          </div>
        </div>

        <div className="note note-success" style={{ marginBottom: 16 }}>
          Permintaan akun Anda sudah diterima{submittedEmail ? ` untuk ${submittedEmail}` : ""}.
        </div>

        <p className="muted">
          Akun Anda belum aktif. <strong>Main Owner</strong> harus menyetujui permintaan dan menentukan hak
          akses terlebih dahulu. Sebelum disetujui, halaman dashboard tidak dapat dibuka dan kata sandi Anda
          tidak dapat dipakai untuk login.
        </p>

        <ol className="small muted" style={{ marginTop: 16, paddingLeft: 20 }}>
          <li>Main Owner membuka menu <strong>Kelola Akun Owner</strong> di dashboard.</li>
          <li>Main Owner memilih permintaan Anda lalu menekan <strong>Setujui</strong>.</li>
          <li>Setelah disetujui, Anda bisa masuk dengan email/username dan kata sandi sendiri.</li>
        </ol>

        <div className="owner-auth-foot" style={{ marginTop: 20 }}>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <Link to="/owner/login" className="btn btn-primary">Ke Halaman Login</Link>
            <Link to="/" className="btn">Kembali ke Website</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
