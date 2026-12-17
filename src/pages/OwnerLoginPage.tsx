import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  getOwnerInviteInfo,
  getOwnerRegistrationStatus,
  getOwnerSession,
  hasOwnerSession,
  loginOwner,
  registerOwnerWithInvite,
  type OwnerInviteInfo,
} from "../context/AppContext";

type Mode = "login" | "register";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

const PERMISSION_LABELS: Record<string, string> = {
  transactions: "Transaksi",
  products: "Produk",
  recipes: "Resep",
  stock: "Stok",
  analysis: "Analisis",
  restock: "Restock",
  reports: "Laporan",
  settings: "Pengaturan",
  menu: "Menu",
  flexible: "Pengaturan Fleksibel",
};

export function OwnerLoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialInvite = (searchParams.get("invite") || "").trim();
  const initialMode: Mode =
    searchParams.get("mode") === "register" || initialInvite ? "register" : "login";

  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [inviteCode, setInviteCode] = useState(initialInvite);
  const [inviteInfo, setInviteInfo] = useState<OwnerInviteInfo | null>(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const [status, setStatus] = useState<{
    canRegister: boolean;
    publicRegistration?: boolean;
    adminManaged?: boolean;
    inviteRequired?: boolean;
    maxOwners: number;
    activeCount?: number;
    slotsLeft?: number;
    hasOwner?: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    if (hasOwnerSession()) {
      void getOwnerSession()
        .then(() => {
          if (active) navigate("/owner", { replace: true });
        })
        .catch(() => {
          // Sesi lama sudah tidak valid; lanjutkan tampilan login.
        });
    }
    void getOwnerRegistrationStatus()
      .then((data) => {
        if (!active) return;
        setStatus(data);
        setStatusError(false);
      })
      .catch(() => {
        if (!active) return;
        setStatus(null);
        setStatusError(true);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  // Validasi kode undangan ke server (tanpa mendaftarkan akun).
  useEffect(() => {
    if (mode !== "register") return;
    const code = inviteCode.trim();
    if (code.length < 8) {
      setInviteInfo(null);
      return;
    }
    let active = true;
    setInviteLoading(true);
    void getOwnerInviteInfo(code)
      .then((info) => {
        if (active) setInviteInfo(info);
      })
      .catch(() => {
        if (active) setInviteInfo({ valid: false, reason: "Kode undangan tidak dapat diverifikasi." });
      })
      .finally(() => {
        if (active) setInviteLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, inviteCode]);

  const maxOwners = status?.maxOwners || 5;
  const activeCount = status?.activeCount ?? 0;
  const slotsLeft = status?.slotsLeft ?? Math.max(0, maxOwners - activeCount);
  const quotaFull = slotsLeft <= 0;
  const inviteValid = inviteInfo?.valid === true && !quotaFull;

  const switchMode = (next: Mode) => {
    setMode(next);
    setError("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");

    if (mode === "login") {
      const cleanIdentifier = identifier.trim();
      if (!cleanIdentifier || !password) {
        setError("Email/username dan kata sandi wajib diisi.");
        return;
      }
      if (cleanIdentifier.includes("@") && !EMAIL_PATTERN.test(cleanIdentifier)) {
        setError("Format email tidak valid. Contoh: owner@sampaharu.com");
        return;
      }
      if (!cleanIdentifier.includes("@") && cleanIdentifier.length < 3) {
        setError("Email atau username minimal 3 karakter.");
        return;
      }

      setLoading(true);
      try {
        await loginOwner(cleanIdentifier, password);
        navigate("/owner", { replace: true });
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Terjadi kesalahan. Coba lagi.");
      } finally {
        setLoading(false);
      }
      return;
    }

    const cleanCode = inviteCode.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim().toLowerCase();
    const cleanName = name.trim();

    if (!cleanCode) {
      setError("Kode undangan wajib diisi. Minta tautan undangan kepada Main Owner.");
      return;
    }
    if (!cleanName) {
      setError("Nama lengkap wajib diisi.");
      return;
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError("Format email tidak valid. Contoh: staff@sampaharu.com");
      return;
    }
    if (!USERNAME_PATTERN.test(cleanUsername)) {
      setError("Username 3-32 karakter, hanya huruf kecil, angka, titik, garis bawah, atau strip.");
      return;
    }
    if (password.length < 8) {
      setError("Kata sandi minimal 8 karakter.");
      return;
    }
    if (password !== confirm) {
      setError("Konfirmasi kata sandi tidak sama.");
      return;
    }
    if (!inviteInfo) {
      setError("Periksa kode undangan terlebih dahulu.");
      return;
    }
    if (!inviteInfo.valid) {
      setError(inviteInfo.reason || "Undangan tidak valid. Hubungi Main Owner untuk mendapatkan akses.");
      return;
    }
    if (quotaFull) {
      setError(`Kapasitas akun sudah penuh (${maxOwners}/${maxOwners}). Hubungi Main Owner.`);
      return;
    }

    setLoading(true);
    try {
      await registerOwnerWithInvite({
        code: cleanCode,
        name: cleanName,
        email: cleanEmail,
        username: cleanUsername,
        password,
      });
      navigate("/owner", { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Pendaftaran gagal. Coba lagi.");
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
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9h12a3 3 0 1 1 0 6h-1.2"/><path d="M3 9v5a4 4 0 0 0 4 4h4a4 4 0 0 0 4-4V9"/><path d="M7 3v2M11 3v2"/></svg>
            </span>
            <span className="showcase-eyebrow">SAMPAHARU OWNER PORTAL</span>
            <h2>KELOLA PRODUK, STOK & TRANSAKSI OUTLET.</h2>
            <p>
              Dashboard operasional terpadu untuk memantau penjualan harian, verifikasi QRIS, resep bahan baku, dan analisis EOQ/ROP.
            </p>
            <ul className="auth-benefit-list">
              <li><span style={{display:'inline-flex'}}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M8 3h8l1 4H7l1-4Z"/><path d="M7 7h10l-1 14H8L7 7Z"/></svg></span><span>Sinkron langsung dengan Katalog Customer</span></li>
              <li><span style={{display:'inline-flex'}}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3 20 6v5c0 5.25-3.4 8.1-8 10-4.6-1.9-8-4.75-8-10V6l8-3Z"/><path d="m9 12 2 2 4-5"/></svg></span><span>Akses terenkripsi PBKDF2 & token sesi</span></li>
            </ul>
            <Link to="/" className="btn btn-outline-light" style={{ alignSelf: "flex-start", marginTop: 8 }}>
              <span>← Kembali ke Customer Version</span>
            </Link>
          </aside>

          <div className="card auth-card owner-auth-card">
            <div className="auth-card-head">
              <span className="eyebrow">OWNER PORTAL</span>
              <h1>{mode === "register" ? "DAFTAR AKUN STAFF" : "MASUK KE OWNER PORTAL"}</h1>
              <p className="muted small">
                {mode === "register"
                  ? "Pendaftaran hanya untuk penerima undangan Main Owner. Masukkan kode undangan untuk membuat akun Staff."
                  : "Masuk menggunakan email atau username dan kata sandi akun yang terdaftar."}
              </p>
            </div>

        <div className="owner-auth-tabs" role="tablist" aria-label="Pilih mode autentikasi">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={`owner-auth-tab ${mode === "login" ? "active" : ""}`}
            onClick={() => switchMode("login")}
          >
            Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={`owner-auth-tab ${mode === "register" ? "active" : ""}`}
            onClick={() => switchMode("register")}
          >
            Daftar
          </button>
        </div>

        {status && (
          <div className="owner-auth-quota">
            <span>Kapasitas akun aktif</span>
            <span className={`badge ${quotaFull ? "badge-warn" : "badge-neutral"}`}>
              {activeCount} / {maxOwners} terpakai
            </span>
          </div>
        )}

        {statusError && (
          <div className="note note-warning" style={{ marginBottom: 14 }}>
            Status server tidak dapat dimuat saat ini. Pastikan koneksi ke API tersedia sebelum masuk.
          </div>
        )}

        {mode === "register" && !inviteCode.trim() && (
          <div className="note" style={{ marginBottom: 14 }}>
            Anda dapat mengajukan akun tanpa undangan melalui{" "}
            <Link to="/owner/register">halaman pendaftaran</Link>. Permintaan harus disetujui Main Owner
            sebelum akun dapat login. Jika sudah memiliki kode undangan, isi kolom di bawah ini.
          </div>
        )}

        {mode === "register" && inviteCode.trim() && (
          <div
            className={`note ${inviteValid ? "note-success" : inviteInfo ? "note-warning" : ""}`}
            style={{ marginBottom: 14 }}
          >
            {inviteLoading || (!inviteInfo && inviteCode.trim()) ? (
              "Memeriksa kode undangan..."
            ) : inviteValid ? (
              <>
                Undangan valid untuk <strong>{inviteInfo?.tenantName || "Sampaharu"}</strong> sebagai{" "}
                <strong>Staff</strong>. Hak akses:{" "}
                {(inviteInfo?.permissions || []).map((key) => PERMISSION_LABELS[key] || key).join(", ") ||
                  "Dashboard saja"}
                .
              </>
            ) : (
              <>
                {inviteInfo?.reason || "Undangan tidak valid."}{" "}
                <strong>Hubungi Main Owner untuk mendapatkan akses.</strong>
              </>
            )}
          </div>
        )}

        {mode === "register" && quotaFull && (
          <div className="note note-warning" style={{ marginBottom: 14 }}>
            Kapasitas akun sudah penuh ({maxOwners}/{maxOwners}). Pendaftaran ditutup; hubungi Main Owner.
          </div>
        )}

        <form onSubmit={submit} noValidate>
          {mode === "login" ? (
            <>
              <div className="field">
                <label htmlFor="owner-identifier">Email atau Username</label>
                <input
                  id="owner-identifier"
                  type="text"
                  inputMode="email"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="owner@sampaharu.com atau owner"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={loading}
                />
              </div>

              <div className="field">
                <label htmlFor="owner-password">Kata Sandi</label>
                <div className="password-input-row">
                  <input
                    id="owner-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    autoComplete="current-password"
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className="btn btn-small password-toggle-btn"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? "Sembunyikan" : "Tampilkan"}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="field">
                <label htmlFor="owner-invite">Kode Undangan</label>
                <input
                  id="owner-invite"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="Tempel kode undangan dari Main Owner"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={loading}
                />
              </div>

              <div className="field">
                <label htmlFor="owner-name">Nama Lengkap</label>
                <input
                  id="owner-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama lengkap Staff"
                  autoComplete="name"
                  disabled={loading}
                />
              </div>

              <div className="field">
                <label htmlFor="owner-email">Email</label>
                <input
                  id="owner-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@sampaharu.com"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={loading}
                />
              </div>

              <div className="field">
                <label htmlFor="owner-username">Username</label>
                <input
                  id="owner-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  placeholder="staff"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={loading}
                />
                <p className="small muted">3-32 karakter: huruf kecil, angka, titik, garis bawah, atau strip.</p>
              </div>

              <div className="field">
                <label htmlFor="owner-password">Kata Sandi</label>
                <div className="password-input-row">
                  <input
                    id="owner-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    autoComplete="new-password"
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className="btn btn-small password-toggle-btn"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? "Sembunyikan" : "Tampilkan"}
                  </button>
                </div>
              </div>

              <div className="field">
                <label htmlFor="owner-confirm">Konfirmasi Kata Sandi</label>
                <input
                  id="owner-confirm"
                  type={showPassword ? "text" : "password"}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Ulangi kata sandi"
                  autoComplete="new-password"
                  disabled={loading}
                />
              </div>
            </>
          )}

          {error && (
            <div className="note note-danger" role="alert" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary owner-auth-submit"
            disabled={loading || (mode === "register" && !inviteValid)}
          >
            {loading
              ? "Memproses..."
              : mode === "register"
                ? "Daftar & Masuk ke Dashboard"
                : "Masuk ke Dashboard"}
          </button>
        </form>

        <div className="owner-auth-foot">
          <p className="small muted">
            {mode === "register" ? "Tanpa kode undangan? " : "Belum punya akun? "}
            <Link to="/owner/register">Ajukan pendaftaran akun</Link> — menunggu persetujuan Main Owner.
          </p>
          <Link to="/owner-demo" className="btn btn-small" style={{ marginBottom: 10, display: "inline-flex" }}>
            Lihat Demo Owner (Data Dummy)
          </Link>
          <div>
            <Link to="/" className="small owner-auth-back">
              ← Kembali ke Halaman Customer
            </Link>
          </div>
        </div>
      </div>
        </div>
      </div>
    </div>
  );
}
