import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PageHeader, SampleNote } from "../components/ui";
import { loginOwner } from "../context/AppContext";

export function OwnerLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError("Email dan kata sandi wajib diisi.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await loginOwner(email.trim(), password);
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
          title="Masuk ke Owner Portal"
          description="Gunakan akun pemilik atau staf yang diberi akses."
        />
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="owner@sampaharu.co"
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
            />
          </div>
          {error && <div className="note note-danger">{error}</div>}
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading}
            style={{ width: "100%", marginTop: error ? 10 : 0 }}
          >
            {loading ? "Memeriksa akses..." : "Masuk ke Dashboard"}
          </button>
        </form>
        <div style={{ marginTop: 16 }}>
          <SampleNote>
            Login Owner terhubung ke API. Jika OWNER_PASSWORD belum diset di server,
            mode demo lokal menerima kata sandi apa pun.
          </SampleNote>
        </div>
        <p className="small muted" style={{ marginTop: 14 }}>
          <Link to="/">← Kembali ke Customer Version</Link>
        </p>
      </div>
    </div>
  );
}
