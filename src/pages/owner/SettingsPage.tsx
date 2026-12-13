import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Card, PageHeader, StatusBadge } from "../../components/ui";
import { apiBase } from "../../context/AppContext";

type PaymentSettings = { qrisEnabled: boolean; qrisMerchantName: string; qrisInstructions: string; qrisImageUrl: string; paymentMode?: string };

async function ownerFetch(path: string, init?: RequestInit) {
  const token = localStorage.getItem("sampaharu.owner-token.v1");
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type") && !(init?.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${apiBase}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as {error?:string}).error || `HTTP ${res.status}`);
  return data as any;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.includes(",") ? result.split(",")[1] : result);
    };
    reader.onerror = () => reject(new Error("Gagal membaca file"));
    reader.readAsDataURL(file);
  });
}

export function SettingsPage() {
  const isDemo = typeof window !== "undefined" && window.location.pathname.startsWith("/owner-demo");
  const [settings, setSettings] = useState<PaymentSettings>({ qrisEnabled: false, qrisMerchantName: "", qrisInstructions: "", qrisImageUrl: "" });
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isDemo) {
      setSettings({
        qrisEnabled: true,
        qrisMerchantName: "Sampaharu Coffee (Demo)",
        qrisInstructions: "Scan QRIS, bayar sesuai total, lalu unggah bukti transfer di halaman status pesanan.",
        qrisImageUrl: "",
        paymentMode: "manual_qris",
      });
      return;
    }
    ownerFetch("/payment-settings").then(d => setSettings(d.paymentSettings)).catch(()=>{});
  }, [isDemo]);

  const onFile = (f: File | null) => {
    setFile(f);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(f ? URL.createObjectURL(f) : "");
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (isDemo) { setError("Mode demo: pengaturan tidak disimpan ke server."); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      const body: any = {
        qrisEnabled: settings.qrisEnabled,
        qrisMerchantName: settings.qrisMerchantName,
        qrisInstructions: settings.qrisInstructions,
      };
      if (file) {
        if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) throw new Error("Format QRIS harus PNG/JPG/WEBP.");
        if (file.size > 5 * 1024 * 1024) throw new Error("Ukuran QRIS maksimal 5MB.");
        body.qrisImageBase64 = await fileToBase64(file);
        body.qrisImageContentType = file.type;
      }
      const data = await ownerFetch("/owner/payment-settings", { method: "PUT", body: JSON.stringify(body) });
      setSettings(data.paymentSettings);
      setFile(null); if (preview) URL.revokeObjectURL(preview); setPreview("");
      setMessage("Pengaturan QRIS tersimpan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally { setSaving(false); }
  };

  const removeImage = async () => {
    if (isDemo) { setError("Mode demo: pengaturan tidak disimpan ke server."); return; }
    if (!window.confirm("Hapus gambar QRIS?")) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const data = await ownerFetch("/owner/payment-settings", { method: "PUT", body: JSON.stringify({ ...settings, removeQrisImage: true }) });
      setSettings(data.paymentSettings);
      setMessage("Gambar QRIS dihapus.");
    } catch (err) { setError(err instanceof Error ? err.message : "Gagal."); }
    finally { setSaving(false); }
  };

  const qrisUrl = preview || (settings.qrisImageUrl ? (settings.qrisImageUrl.startsWith("http") ? settings.qrisImageUrl : `${apiBase.replace(/\/api$/,'')}${settings.qrisImageUrl.startsWith('/api')? '' : ''}${settings.qrisImageUrl}`) : "");

  return (
    <>
      <PageHeader
        eyebrow="Konfigurasi"
        title="Pengaturan"
        description="Pengaturan QRIS manual, pembayaran, dan parameter operasional tenant ini."
        action={<Link to="/owner/flexible-settings" className="btn">Pengaturan Fleksibel</Link>}
      />
      {message && <div className="note" style={{marginBottom:16}}>{message}</div>}
      {error && <div className="note note-danger" style={{marginBottom:16}}>{error}</div>}
      <div className="grid-2">
        <Card title="QRIS Manual (Per Tenant)">
          <form onSubmit={save}>
            <div className="field">
              <label style={{display:'flex', gap:8, alignItems:'center'}}>
                <input type="checkbox" checked={settings.qrisEnabled} onChange={e=>setSettings(s=>({...s,qrisEnabled:e.target.checked}))} />
                Aktifkan QRIS manual
              </label>
            </div>
            <div className="field">
              <label>Nama merchant / penerima</label>
              <input value={settings.qrisMerchantName} onChange={e=>setSettings(s=>({...s,qrisMerchantName:e.target.value}))} placeholder="Contoh: Sampaharu Coffee" />
            </div>
            <div className="field">
              <label>Instruksi untuk customer</label>
              <textarea rows={3} value={settings.qrisInstructions} onChange={e=>setSettings(s=>({...s,qrisInstructions:e.target.value}))} placeholder="Scan QRIS, bayar sesuai total, lalu unggah bukti transfer di halaman status pesanan." />
            </div>
            <div className="field">
              <label>Gambar QRIS (PNG/JPG/WEBP, maks 5MB)</label>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>onFile(e.target.files?.[0] || null)} />
            </div>
            {qrisUrl && (
              <div style={{marginBottom:12}}>
                <div className="small muted" style={{marginBottom:6}}>Preview QRIS:</div>
                <img src={qrisUrl} alt="QRIS tenant" style={{maxWidth:260, width:'100%', borderRadius:12, border:'1px solid #e5e7eb'}} />
              </div>
            )}
            <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
              <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "Menyimpan..." : "Simpan QRIS"}</button>
              {settings.qrisImageUrl && <button type="button" className="btn" onClick={()=>void removeImage()} disabled={saving}>Hapus Gambar</button>}
            </div>
            <p className="small muted" style={{marginTop:10}}>QRIS ini khusus tenant ini (tidak dibagikan ke tenant lain). Bukti transfer diverifikasi manual oleh owner.</p>
          </form>
        </Card>

        <Card title="Metode Pembayaran">
          <div className="info-row"><span>Tunai di outlet</span><StatusBadge status="Aktif" /></div>
          <div className="info-row"><span>QRIS Manual (upload bukti)</span><StatusBadge status={settings.qrisEnabled ? "Aktif" : "Nonaktif"} /></div>
          <div className="info-row"><span>Payment Gateway otomatis</span><StatusBadge status="Butuh integrasi" /></div>
          <p className="small muted" style={{marginTop:10}}>Pembayaran QRIS saat ini bersifat manual: customer upload bukti, owner verifikasi. Jangan dianggap lunas otomatis.</p>
        </Card>

        <Card title="Akses & Peran">
          <div className="info-row"><span>Owner</span><StatusBadge status="Aktif" /></div>
          <div className="info-row"><span>Staff (opsional)</span><StatusBadge status="Sesuai kebutuhan" /></div>
          <p className="small muted" style={{marginTop:10}}>Kelola akun owner di menu "Akun Owner" (maks. 5 per tenant).</p>
        </Card>

        <Card title="Parameter Persediaan">
          <div className="info-row"><span>Aturan potong stok</span><strong>Setelah pembayaran diverifikasi/lunas</strong></div>
          <div className="info-row"><span>Idempotensi</span><strong>Aktif (anti dobel potong/catat)</strong></div>
          <div className="note">Pastikan resep dan biaya bahan diisi agar HPP/laba tersnapshot otomatis.</div>
        </Card>
      </div>
    </>
  );
}
