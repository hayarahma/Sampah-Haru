import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  getOwnerRegistrationStatus,
  registerOwnerRequest,
} from "../context/AppContext";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

export function OwnerRegisterPage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{
    publicRegistration?: boolean;
    canRegister: boolean;
    maxOwners: number;
    activeCount?: number;
    slotsLeft?: number;
    pendingCount?: number;
  } | null>(null);
  const [statusError, setStatusError] = useState(false);

  useEffect(() => {
    let active = true;
    void getOwnerRegistrationStatus()
      .then((data) => {
        if (active) {
          setStatus(data);
          setStatusError(false);
        }
      })
      .catch(() => {
        if (active) {
          setStatus(null);
          setStatusError(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const maxOwners = status?.maxOwners ?? 5;
  const activeCount = status?.activeCount ?? 0;
  const slotsLeft = status?.slotsLeft ?? Math.max(0, maxOwners - activeCount);
  const quotaFull = slotsLeft <= 0;
  const registrationClosed = status?.publicRegistration === false;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim().toLowerCase();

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

    setLoading(true);
    try {
      await registerOwnerRequest({
        name: cleanName,
        email: cleanEmail,
        username: cleanUsername,
        password,
      });
      navigate("/owner/pending-approval", { replace: true, state: { email: cleanEmail } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Pendaftaran gagal. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="owner-auth-page">
      <div className="card login-card owner-auth-card">
        <div className="owner-auth-brand">
          <div className="owner-auth-logo" aria-hidden="true">☕</div>
          <div>
            <span className="eyebrow">Sampaharu Coffee • Owner Portal</span>
            <h1>Ajukan Akun Staff</h1>
          </div>
        </div>

        <p className="muted owner-auth-desc">
          Isi data berikut untuk mengajukan akun Owner/Staff. Akun Anda dibuat setelah{" "}
          <strong>Main Owner menyetujui</strong> permintaan ini. Sebelum disetujui, akun belum bisa login
          atau membuka dashboard.
        </p>

        <div className="owner-auth-tabs" role="tablist" aria-label="Pilih mode autentikasi">
          <Link className="owner-auth-tab" to="/owner/login">Login</Link>
          <Link className="owner-auth-tab active" to="/owner/register" aria-current="page">Daftar</Link>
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
            Status server tidak dapat dimuat. Periksa koneksi sebelum mengirim pendaftaran.
          </div>
        )}
        {registrationClosed && (
          <div className="note note-warning" style={{ marginBottom: 14 }}>
            Pendaftaran publik sedang ditutup. Hubungi Main Owner untuk mendapatkan undangan.
          </div>
        )}
        {quotaFull && (
          <div className="note note-warning" style={{ marginBottom: 14 }}>
            Kapasitas akun sudah penuh ({maxOwners}/{maxOwners}). Hubungi Main Owner.
          </div>
        )}
        {typeof status?.pendingCount === "number" && status.pendingCount > 0 && (
          <p className="small muted" style={{ marginBottom: 14 }}>
            {status.pendingCount} pendaftaran sedang menunggu persetujuan.
          </p>
        )}

        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="register-name">Nama Lengkap</label>
            <input
              id="register-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama lengkap"
              autoComplete="name"
              disabled={loading}
            />
          </div>

          <div className="field">
            <label htmlFor="register-email">Email</label>
            <input
              id="register-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value.toLowerCase())}
              placeholder="staff@sampaharu.com"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={loading}
            />
          </div>

          <div className="field">
            <label htmlFor="register-username">Username</label>
            <input
              id="register-username"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              placeholder="staff"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={loading}
            />
            <p className="small muted">3-32 karakter: huruf kecil, angka, titik, garis bawah, atau strip.</p>
          </div>

          <div className="field">
            <label htmlFor="register-password">Kata Sandi</label>
            <div className="password-input-row">
              <input
                id="register-password"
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
            <label htmlFor="register-confirm">Konfirmasi Kata Sandi</label>
            <input
              id="register-confirm"
              type={showPassword ? "text" : "password"}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Ulangi kata sandi"
              autoComplete="new-password"
              disabled={loading}
            />
          </div>

          {error && (
            <div className="note note-danger" role="alert" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary owner-auth-submit"
            disabled={loading || quotaFull || registrationClosed}
          >
            {loading ? "Mengirim..." : "Ajukan Pendaftaran"}
          </button>
        </form>

        <div className="owner-auth-foot">
          <p className="small muted">
            Sudah memiliki akun yang disetujui? <Link to="/owner/login">Masuk di sini</Link>.
          </p>
          <div>
            <Link to="/" className="small owner-auth-back">
              ← Kembali ke Halaman Customer
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
