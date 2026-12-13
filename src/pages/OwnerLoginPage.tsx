import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  getOwnerRegistrationStatus,
  getOwnerSession,
  hasOwnerSession,
  loginOwner,
  registerOwner,
} from "../context/AppContext";

type Mode = "login" | "register";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function OwnerLoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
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
        if (data.publicRegistration && !data.hasOwner) setMode("register");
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

  const maxOwners = status?.maxOwners || 5;
  const activeCount = status?.activeCount ?? 0;
  const slotsLeft = status?.slotsLeft ?? (status ? Math.max(0, maxOwners - activeCount) : null);
  const publicRegistration = status?.publicRegistration === true;
  const canRegister = publicRegistration && (status?.canRegister ?? false);
  const showRegister = publicRegistration;

  const switchMode = (next: Mode) => {
    if (next === "register" && !publicRegistration) return;
    setMode(next);
    setError("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");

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

    if (mode === "register") {
      if (!EMAIL_PATTERN.test(cleanIdentifier)) {
        setError("Pendaftaran memerlukan alamat email yang valid.");
        return;
      }
      if (!name.trim()) {
        setError("Nama lengkap wajib diisi.");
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
      if (!canRegister) {
        setError("Pendaftaran publik Owner dinonaktifkan. Akun Owner dibuat oleh Main Owner.");
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === "register") {
        await registerOwner(name.trim(), cleanIdentifier.toLowerCase(), password);
      } else {
        await loginOwner(cleanIdentifier, password);
      }
      navigate("/owner", { replace: true });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Terjadi kesalahan. Coba lagi.";
      setError(message);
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
            <h1>{mode === "register" ? "Daftar Akun Owner" : "Masuk Owner"}</h1>
          </div>
        </div>

        <p className="muted owner-auth-desc">
          {mode === "register"
            ? "Daftarkan akun Owner untuk mengelola toko. Akun pertama otomatis menjadi Main Owner."
            : "Masuk menggunakan email atau username dan kata sandi akun Owner yang terdaftar."}
        </p>

        {showRegister && (
          <div className="owner-auth-tabs" role="tablist" aria-label="Pilih mode autentikasi Owner">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`owner-auth-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => switchMode("login")}
            >
              Login Owner
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`owner-auth-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => switchMode("register")}
            >
              Daftar Owner
            </button>
          </div>
        )}

        {status && showRegister && (
          <div className="owner-auth-quota">
            <span>Kuota akun Owner aktif</span>
            <span className={`badge ${canRegister ? "badge-neutral" : "badge-warn"}`}>
              {activeCount} / {maxOwners} terpakai
            </span>
          </div>
        )}

        {statusError && (
          <div className="note note-warning" style={{ marginBottom: 14 }}>
            Status server tidak dapat dimuat saat ini. Pastikan koneksi ke API tersedia sebelum login.
          </div>
        )}

        {status && !showRegister && (
          <div className="note" style={{ marginBottom: 14 }}>
            Pendaftaran publik dinonaktifkan. Akun Owner hanya dapat dibuat oleh Main Owner melalui menu
            <strong> Akun Owner</strong>.
          </div>
        )}

        {mode === "register" && !canRegister && (
          <div className="note note-warning" style={{ marginBottom: 14 }}>
            Kuota akun Owner sudah penuh ({maxOwners}/{maxOwners} akun aktif). Pendaftaran ditutup; silakan login
            dengan akun yang sudah terdaftar atau hubungi Main Owner.
          </div>
        )}

        <form onSubmit={submit} noValidate>
          {mode === "register" && (
            <div className="field">
              <label htmlFor="owner-name">Nama Lengkap</label>
              <input
                id="owner-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama pemilik atau pengelola"
                autoComplete="name"
                disabled={loading || !canRegister}
              />
            </div>
          )}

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
              disabled={loading || (mode === "register" && !canRegister)}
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
                placeholder={mode === "register" ? "Minimal 8 karakter" : "Masukkan kata sandi"}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                disabled={loading || (mode === "register" && !canRegister)}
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

          {mode === "register" && (
            <div className="field">
              <label htmlFor="owner-confirm">Konfirmasi Kata Sandi</label>
              <input
                id="owner-confirm"
                type={showPassword ? "text" : "password"}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Ulangi kata sandi"
                autoComplete="new-password"
                disabled={loading || !canRegister}
              />
            </div>
          )}

          {error && (
            <div className="note note-danger" role="alert" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary owner-auth-submit"
            disabled={loading || (mode === "register" && !canRegister)}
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
            {mode === "register"
              ? `Pendaftaran aktif selama kuota tersedia (maksimal ${maxOwners} akun).${slotsLeft !== null ? ` Sisa slot: ${slotsLeft}.` : ""}`
              : "Lupa kata sandi atau butuh akun baru? Hubungi Main Owner untuk pengaturan akun."}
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
  );
}
