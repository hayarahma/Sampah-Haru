import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  getCustomerSession,
  loginCustomer,
  logoutCustomer,
  registerCustomer,
  type CustomerProfile,
} from "../../context/AppContext";
import {
  IconArrowRight,
  IconBottle,
  IconCheckCircle,
  IconReceipt,
  IconShield,
  IconUser,
} from "../../components/icons";

export function ProfilePage() {
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void getCustomerSession()
      .then((d) => setCustomer(d.customer))
      .catch(() => {});
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!email.trim() || !password) {
      setError("Email dan kata sandi wajib diisi.");
      return;
    }
    if (mode === "register") {
      if (!name.trim()) {
        setError("Nama wajib diisi.");
        return;
      }
      if (password.length < 8) {
        setError("Kata sandi minimal 8 karakter.");
        return;
      }
    }
    setLoading(true);
    try {
      const data =
        mode === "register"
          ? await registerCustomer({
              name: name.trim(),
              email: email.trim(),
              password,
              phone: phone.trim(),
            })
          : await loginCustomer({ email: email.trim(), password });
      setCustomer(data.customer);
      setPassword("");
      setMessage(
        mode === "register" ? "Akun berhasil dibuat dan Anda sudah masuk." : "Berhasil masuk.",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal memproses.");
    } finally {
      setLoading(false);
    }
  };

  const doLogout = async () => {
    await logoutCustomer().catch(() => {});
    setCustomer(null);
    setMessage("Anda sudah keluar.");
  };

  return (
    <div className="container page auth-editorial-page">
      <div className="auth-editorial-header">
        <span className="eyebrow">AKUN CUSTOMER</span>
        <h1>{customer ? "PROFIL & RIWAYAT SAYA" : mode === "register" ? "DAFTAR AKUN BARU" : "MASUK KE SAMPAHARU"}</h1>
        <p className="muted">
          {customer
            ? "Akun Anda tersimpan di database dan terhubung ke seluruh riwayat pesanan."
            : "Masuk atau daftar agar pesanan dan status racikan barista tersimpan rapi di akun Anda."}
        </p>
      </div>

      {message && (
        <div className="note note-success" style={{ marginBottom: 20 }}>
          {message}
        </div>
      )}
      {error && (
        <div className="note note-danger" style={{ marginBottom: 20 }}>
          {error}
        </div>
      )}

      {customer ? (
        <div className="profile-editorial-grid">
          <div className="profile-brand-panel">
            <span className="profile-avatar-badge" aria-hidden="true">
              <IconUser size={28} />
            </span>
            <span className="showcase-eyebrow">MEMBER SAMPAHARU</span>
            <h2>{customer.name || "Pelanggan Sampaharu"}</h2>
            <p>
              Terima kasih telah menikmati kopi rumahan Sampaharu. Pesanan yang dibuat saat login otomatis tersinkron ke halaman status.
            </p>
            <div className="profile-panel-actions">
              <Link to="/status" className="btn btn-outline-light">
                <IconReceipt size={15} />
                <span>Lihat Pesanan Saya</span>
              </Link>
              <Link to="/#menu" className="btn btn-soft">
                <span>Pesan Menu Lagi</span>
                <IconArrowRight size={15} />
              </Link>
            </div>
          </div>

          <div className="card profile-card">
            <div className="profile-card-head">
              <span className="eyebrow">DETAIL AKUN</span>
              <h2>Informasi Pelanggan</h2>
            </div>
            <div className="info-row">
              <span className="muted">Nama Lengkap</span>
              <strong>{customer.name || "-"}</strong>
            </div>
            <div className="info-row">
              <span className="muted">Email</span>
              <strong>{customer.email}</strong>
            </div>
            <div className="info-row">
              <span className="muted">Nomor WhatsApp</span>
              <strong>{customer.phone || "-"}</strong>
            </div>
            <div className="profile-card-foot">
              <Link to="/status" className="btn btn-primary">
                <span>Riwayat & Status Pesanan</span>
                <IconArrowRight size={15} />
              </Link>
              <button type="button" className="btn btn-soft" onClick={() => void doLogout()}>
                Keluar
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="auth-split-layout">
          <aside className="auth-brand-aside">
            <span className="auth-aside-icon" aria-hidden="true">
              <IconBottle size={26} />
            </span>
            <span className="showcase-eyebrow">SAMPAHARU COFFEE</span>
            <h2>A LITTLE JOY IN EVERY MOMENT.</h2>
            <p>
              Nikmati pemesanan lebih cepat, lacak status racikan barista secara real-time, dan simpan seluruh riwayat transaksi Anda.
            </p>
            <ul className="auth-benefit-list">
              <li>
                <IconCheckCircle size={16} />
                <span>Riwayat pesanan tersimpan otomatis</span>
              </li>
              <li>
                <IconCheckCircle size={16} />
                <span>Pantau status QRIS & barista langsung</span>
              </li>
              <li>
                <IconShield size={16} />
                <span>Kata sandi terenkripsi aman</span>
              </li>
            </ul>
          </aside>

          <div className="card auth-card">
            <div className="auth-card-head">
              <span className="eyebrow">AKSES PELANGGAN</span>
              <h2>{mode === "register" ? "Buat Akun" : "Selamat Datang Kembali"}</h2>
              <p className="muted small">
                {mode === "register"
                  ? "Daftar untuk menyimpan riwayat dan status pesanan Anda."
                  : "Masuk untuk melihat pesanan dan melanjutkan pemesanan dengan mudah."}
              </p>
            </div>

            <div className="auth-tabs">
              <button
                type="button"
                className={`auth-tab ${mode === "login" ? "active" : ""}`}
                onClick={() => setMode("login")}
              >
                Masuk
              </button>
              <button
                type="button"
                className={`auth-tab ${mode === "register" ? "active" : ""}`}
                onClick={() => setMode("register")}
              >
                Daftar
              </button>
            </div>

            <form onSubmit={submit}>
              {mode === "register" && (
                <div className="field">
                  <label htmlFor="cname">Nama Lengkap</label>
                  <input
                    id="cname"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama Anda"
                    autoComplete="name"
                  />
                </div>
              )}
              <div className="field">
                <label htmlFor="cemail">Email</label>
                <input
                  id="cemail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  autoComplete="email"
                />
              </div>
              {mode === "register" && (
                <div className="field">
                  <label htmlFor="cphone">Nomor WhatsApp (opsional)</label>
                  <input
                    id="cphone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    autoComplete="tel"
                  />
                </div>
              )}
              <div className="field">
                <label htmlFor="cpass">Kata sandi</label>
                <input
                  id="cpass"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "register" ? "Minimal 8 karakter" : "Kata sandi"}
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={loading}
              >
                <span>{loading ? "Memproses..." : mode === "register" ? "Daftar & Masuk" : "Masuk"}</span>
                <IconArrowRight size={15} />
              </button>
            </form>

            <p className="small muted auth-footnote">
              {mode === "register"
                ? "Kata sandi disimpan aman di database. "
                : "Belum punya akun? Pilih tab Daftar. "}
              Pesanan yang Anda buat saat login otomatis terhubung ke akun ini.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
