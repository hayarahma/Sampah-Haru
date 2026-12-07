import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PageHeader, SampleNote } from "../components/ui";
import { getOwnerRegistrationStatus, loginOwner, registerFirstOwner } from "../context/AppContext";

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
    <div className="container page">
      <div className="card login-card">
        <PageHeader
          eyebrow="Owner Portal"
          title={mode === "register" ? "Daftarkan Owner Pertama" : "Masuk ke Owner Portal"}
          description={
            mode === "register"
              ? "Belum ada akun Owner untuk tenant ini. Buat akun Owner pertama agar bisa mengelola toko."
              : "Gunakan akun pemilik atau staf yang diberi akses."
          }
        />

        {canRegister && (
          <div className="row" style={{ marginBottom: 16, gap: 8 }}>
            <button
              type="button"
              className={`btn btn-small ${mode === "login" ? "btn-primary" : ""}`}
              onClick={() => setMode("login")}
            >
              Masuk
            </button>
            <button
              type="button"
              className={`btn btn-small ${mode === "register" ? "btn-primary" : ""}`}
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
              placeholder="••••••••"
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
            className="btn btn-primary"
            disabled={loading}
            style={{ width: "100%", marginTop: error ? 10 : 0 }}
          >
            {loading
              ? "Memproses..."
              : mode === "register"
                ? "Daftar & Masuk ke Dashboard"
                : "Masuk ke Dashboard"}
          </button>
        </form>
        <div style={{ marginTop: 16 }}>
          <SampleNote>
            {mode === "register"
              ? "Akun Owner pertama disimpan aman (hash PBKDF2) di D1. Setelah terdaftar, email & kata sandi ini bisa dipakai untuk login kembali."
              : "Login Owner terhubung ke API. Maksimal 5 akun Owner aktif per tenant."}
          </SampleNote>
        </div>
        <p className="small muted" style={{ marginTop: 14 }}>
          <Link to="/">← Kembali ke Customer Version</Link>
        </p>
      </div>
    </div>
  );
}
