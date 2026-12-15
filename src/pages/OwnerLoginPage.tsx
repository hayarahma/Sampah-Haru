import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SampleNote } from "../components/ui";
import { getOwnerRegistrationStatus, loginOwner, registerFirstOwner } from "../context/AppContext";
import { IconArrowLeft, IconArrowRight, IconBottle, IconShield, IconStore } from "../components/icons";

export function OwnerLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [canRegister, setCanRegister] = useState<boolean | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");

  useEffect(() => {
    let active = true;
    void getOwnerRegistrationStatus()
      .then((data) => {
        if (!active) return;
        setCanRegister(Boolean(data.canRegister));
        if (data.canRegister) setMode("register");
      })
      .catch(() => {
        if (!active) return;
        setCanRegister(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError("Email dan kata sandi wajib diisi.");
      return;
    }
    if (mode === "register") {
      if (password.length < 8) {
        setError("Kata sandi minimal 8 karakter.");
        return;
      }
      if (password !== confirm) {
        setError("Konfirmasi kata sandi tidak sama.");
        return;
      }
    }
    setError("");
    setLoading(true);
    try {
      if (mode === "register") {
        await registerFirstOwner(email.trim(), password);
      } else {
        await loginOwner(email.trim(), password);
      }
      navigate("/owner");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Gagal masuk. Coba lagi.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="owner-auth-shell">
      <div className="container">
        <div className="auth-split-layout">
          <aside className="auth-brand-aside">
            <span className="auth-aside-icon" aria-hidden="true">
              <IconStore size={26} />
            </span>
            <span className="showcase-eyebrow">SAMPAHARU OWNER PORTAL</span>
            <h2>KELOLA PRODUK, STOK & TRANSAKSI OUTLET.</h2>
            <p>
              Dashboard operasional terpadu untuk memantau penjualan harian, verifikasi QRIS, resep bahan baku, dan analisis EOQ/ROP.
            </p>
            <ul className="auth-benefit-list">
              <li>
                <IconBottle size={16} />
                <span>Sinkron langsung dengan Katalog Customer</span>
              </li>
              <li>
                <IconShield size={16} />
                <span>Akses terenkripsi PBKDF2 & token sesi</span>
              </li>
            </ul>
            <Link to="/" className="btn btn-outline-light" style={{ alignSelf: "flex-start", marginTop: 8 }}>
              <IconArrowLeft size={15} />
              <span>Kembali ke Customer Version</span>
            </Link>
          </aside>

          <div className="card auth-card">
            <div className="auth-card-head">
              <span className="eyebrow">OWNER PORTAL</span>
              <h1>{mode === "register" ? "DAFTAR OWNER PERTAMA" : "MASUK KE OWNER PORTAL"}</h1>
              <p className="muted small">
                {mode === "register"
                  ? "Belum ada akun Owner untuk tenant ini. Buat akun Owner pertama agar bisa mengelola toko."
                  : "Gunakan akun pemilik atau staf yang diberi akses."}
              </p>
            </div>

            {canRegister && (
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
                  Daftar Owner Pertama
                </button>
              </div>
            )}

            <form onSubmit={submit}>
              <div className="field">
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="owner@sampaharu.co"
                  autoComplete="email"
                />
              </div>
              <div className="field">
                <label htmlFor="password">Kata sandi</label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Minimal 8 karakter"
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                />
              </div>
              {mode === "register" && (
                <div className="field">
                  <label htmlFor="confirm">Konfirmasi kata sandi</label>
                  <input
                    id="confirm"
                    type="password"
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    placeholder="Ulangi kata sandi"
                    autoComplete="new-password"
                  />
                </div>
              )}
              {error && <div className="note note-danger">{error}</div>}
              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={loading}
              >
                <span>
                  {loading
                    ? "Memproses..."
                    : mode === "register"
                      ? "Daftar & Masuk ke Dashboard"
                      : "Masuk ke Dashboard"}
                </span>
                <IconArrowRight size={15} />
              </button>
            </form>

            <div style={{ marginTop: 18 }}>
              <SampleNote>
                {mode === "register"
                  ? "Akun Owner pertama disimpan aman (hash PBKDF2) di D1. Setelah terdaftar, email & kata sandi ini bisa dipakai untuk login kembali."
                  : "Login Owner terhubung ke API. Maksimal 5 akun Owner aktif per tenant."}
              </SampleNote>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
