import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "../../components/ui";
import {
  getCustomerSession,
  loginCustomer,
  logoutCustomer,
  registerCustomer,
  type CustomerProfile,
} from "../../context/AppContext";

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
    void getCustomerSession().then((d) => setCustomer(d.customer)).catch(() => {});
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(""); setMessage("");
    if (!email.trim() || !password) { setError("Email dan kata sandi wajib diisi."); return; }
    if (mode === "register") {
      if (!name.trim()) { setError("Nama wajib diisi."); return; }
      if (password.length < 8) { setError("Kata sandi minimal 8 karakter."); return; }
    }
    setLoading(true);
    try {
      const data = mode === "register"
        ? await registerCustomer({ name: name.trim(), email: email.trim(), password, phone: phone.trim() })
        : await loginCustomer({ email: email.trim(), password });
      setCustomer(data.customer);
      setPassword("");
      setMessage(mode === "register" ? "Akun berhasil dibuat dan Anda sudah masuk." : "Berhasil masuk.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal memproses.");
    } finally { setLoading(false); }
  };

  const doLogout = async () => {
    await logoutCustomer().catch(() => {});
    setCustomer(null);
    setMessage("Anda sudah keluar.");
  };

  return (
    <div className="container page">
      <PageHeader
        eyebrow="Akun"
        title={customer ? "Profil Saya" : (mode === "register" ? "Daftar Akun" : "Masuk")}
        description={customer ? "Akun Anda tersimpan di database dan terhubung ke pesanan Anda." : "Masuk atau daftar agar riwayat dan status pesanan Anda tersimpan di akun Anda."}
      />

      {message && <div className="note" style={{ marginBottom: 16 }}>{message}</div>}
      {error && <div className="note note-danger" style={{ marginBottom: 16 }}>{error}</div>}

      {customer ? (
        <div className="card" style={{ maxWidth: 640 }}>
          <div className="info-row"><span className="muted">Nama</span><strong>{customer.name || "-"}</strong></div>
          <div className="info-row"><span className="muted">Email</span><strong>{customer.email}</strong></div>
          <div className="info-row"><span className="muted">Nomor WhatsApp</span><strong>{customer.phone || "-"}</strong></div>
          <div style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link to="/status-pesanan" className="btn btn-primary">Lihat Pesanan Saya</Link>
            <button type="button" className="btn" onClick={() => void doLogout()}>Keluar</button>
          </div>
        </div>
      ) : (
        <div className="card login-card">
          <div className="row" style={{ marginBottom: 16, gap: 8 }}>
            <button type="button" className={`btn btn-small ${mode==="login"?"btn-primary":""}`} onClick={()=>setMode("login")}>Masuk</button>
            <button type="button" className={`btn btn-small ${mode==="register"?"btn-primary":""}`} onClick={()=>setMode("register")}>Daftar</button>
          </div>
          <form onSubmit={submit}>
            {mode === "register" && (
              <div className="field">
                <label htmlFor="cname">Nama</label>
                <input id="cname" value={name} onChange={(e)=>setName(e.target.value)} placeholder="Nama Anda" autoComplete="name" />
              </div>
            )}
            <div className="field">
              <label htmlFor="cemail">Email</label>
              <input id="cemail" type="email" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="nama@email.com" autoComplete="email" />
            </div>
            {mode === "register" && (
              <div className="field">
                <label htmlFor="cphone">Nomor WhatsApp (opsional)</label>
                <input id="cphone" value={phone} onChange={(e)=>setPhone(e.target.value)} placeholder="08..." autoComplete="tel" />
              </div>
            )}
            <div className="field">
              <label htmlFor="cpass">Kata sandi</label>
              <input id="cpass" type="password" value={password} onChange={(e)=>setPassword(e.target.value)} placeholder={mode==="register"?"Minimal 8 karakter":"Kata sandi"} autoComplete={mode==="register"?"new-password":"current-password"} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: "100%" }}>
              {loading ? "Memproses..." : (mode==="register" ? "Daftar & Masuk" : "Masuk")}
            </button>
          </form>
          <p className="small muted" style={{ marginTop: 12 }}>
            {mode==="register" ? "Kata sandi disimpan aman (hash) di database. " : "Belum punya akun? Pilih Daftar. "}
            Pesanan yang Anda buat saat login akan terhubung ke akun ini.
          </p>
        </div>
      )}
    </div>
  );
}
