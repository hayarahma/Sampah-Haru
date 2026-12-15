import { useEffect, useState } from "react";
import { formatRupiah } from "../../data/sampleData";

type Report = {
  period:string; revenue:number; hpp:number|null; grossProfit:number|null; netProfit:number|null;
  ordersCount:number; paidCount:number; avgOrder:number; unknownHppCount:number; note:string;
  topProducts:{name:string;qty:number;revenue:number}[]; series:{label:string;revenue:number;orders:number}[];
};

const periods = [
  { key: "today", label: "Hari Ini" },
  { key: "7d", label: "7 Hari Terakhir" },
  { key: "30d", label: "30 Hari Terakhir" },
  { key: "month", label: "Bulan Ini" },
] as const;

const DEMO_REPORT: Report = {
  period: "7d",
  revenue: 1485000,
  hpp: 520000,
  grossProfit: 965000,
  netProfit: 965000,
  ordersCount: 46,
  paidCount: 42,
  avgOrder: 32282,
  unknownHppCount: 0,
  note: "Data dummy preview lokal (mode demo).",
  topProducts: [
    { name: "Kopi Susu Gula Aren", qty: 28, revenue: 504000 },
    { name: "Caffe Latte", qty: 14, revenue: 308000 },
    { name: "Americano", qty: 12, revenue: 180000 },
  ],
  series: [
    { label: "Sen", revenue: 185000, orders: 6 },
    { label: "Sel", revenue: 210000, orders: 7 },
    { label: "Rab", revenue: 165000, orders: 5 },
    { label: "Kam", revenue: 240000, orders: 7 },
    { label: "Jum", revenue: 295000, orders: 9 },
    { label: "Sab", revenue: 215000, orders: 7 },
    { label: "Min", revenue: 175000, orders: 5 },
  ],
};

export function ReportsPage() {
  const isDemo = typeof window !== "undefined" && window.location.pathname.startsWith("/owner-demo");
  const [period, setPeriod] = useState<string>("7d");
  const [report, setReport] = useState<Report | null>(isDemo ? { ...DEMO_REPORT, period: "7d" } : null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isDemo) {
      setError("");
      setLoading(false);
      setReport({ ...DEMO_REPORT, period });
      return;
    }
    const token = localStorage.getItem("sampaharu.owner-token.v1");
    if (!token) { setError("Sesi owner tidak ditemukan. Silakan login ulang."); return; }
    setLoading(true); setError("");
    const base = (import.meta.env.VITE_API_URL || "http://localhost:4000/api").replace(/\/$/, "");
    fetch(`${base}/owner/reports?period=${encodeURIComponent(period)}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async r => { const d = await r.json().catch(()=>({})); if(!r.ok) throw new Error(d.error||"Gagal memuat laporan"); return d; })
      .then(d => setReport(d.report))
      .catch(e => setError(e.message || "Gagal memuat laporan"))
      .finally(()=>setLoading(false));
  }, [period, isDemo]);

  const series = report?.series ?? [];
  const maxRev = Math.max(1, ...series.map(s=>s.revenue));

  return (
    <div className="reports-page">
      <div className="card reports-period-card">
        <div>
          <div className="reports-eyebrow">LAPORAN PENJUALAN &amp; KEUNTUNGAN</div>
          <h2 className="reports-title">Kinerja Bisnis Anda</h2>
          <p className="reports-subtitle">Data dihitung dari transaksi nyata di database (D1). Tidak ada angka dummy.</p>
        </div>
        <div className="reports-period-controls">
          <div className="reports-period-pills">
            {periods.map((p) => (
              <button key={p.key} type="button" className={`reports-pill ${period === p.key ? "active" : ""}`} onClick={() => setPeriod(p.key)}>{p.label}</button>
            ))}
          </div>
          <div className="reports-period-note">{loading ? "Memuat..." : (report ? `Periode: ${periods.find(p=>p.key===period)?.label}` : "")}</div>
        </div>
      </div>

      {error && <div className="note note-danger" style={{marginBottom:16}}>{error}</div>}

      <div className="reports-kpi-grid">
        <div className="card reports-kpi-card"><div className="reports-kpi-head"><span>Total Pendapatan</span></div><div className="reports-kpi-value">{formatRupiah(report?.revenue ?? 0)}</div><div className="reports-kpi-sub">{report?.paidCount ?? 0} transaksi lunas</div></div>
        <div className="card reports-kpi-card"><div className="reports-kpi-head"><span>Total HPP (Bahan Baku)</span></div><div className="reports-kpi-value">{report?.hpp == null ? "Belum lengkap" : formatRupiah(report.hpp)}</div><div className="reports-kpi-sub">{report?.hpp == null ? "Resep/biaya bahan belum lengkap" : "Dari snapshot resep saat pembayaran"}</div></div>
        <div className="card reports-kpi-card"><div className="reports-kpi-head"><span>Laba Kotor</span></div><div className="reports-kpi-value">{report?.grossProfit == null ? "Belum lengkap" : formatRupiah(report.grossProfit)}</div><div className="reports-kpi-sub">Pendapatan - HPP</div></div>
        <div className="card reports-kpi-card"><div className="reports-kpi-head"><span>Rata-rata Order (Lunas)</span></div><div className="reports-kpi-value">{formatRupiah(report?.avgOrder ?? 0)}</div><div className="reports-kpi-sub">{report?.ordersCount ?? 0} total order (semua status)</div></div>
      </div>

      {report?.note && <div className="note" style={{margin:"16px 0"}}>{report.note}</div>}

      <div className="card reports-panel" style={{marginTop:16}}>
        <div className="reports-panel-head"><div><div className="reports-panel-title">Tren Pendapatan (7 hari)</div><div className="reports-panel-sub">Berdasarkan pesanan lunas</div></div></div>
        {series.length === 0 ? <p className="muted">Belum ada data.</p> : (
          <div className="chart">
            {series.map((s) => (
              <div key={s.label} className="bar-wrap">
                <div className="bar-value">{s.revenue > 0 ? Math.round(s.revenue/1000)+"k" : "0"}</div>
                <div className="bar" style={{ height: `${Math.max(4, (s.revenue / maxRev) * 180)}px` }} />
                <div className="bar-label">{s.label}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card" style={{marginTop:16}}>
        <div className="card-head"><h3>Produk Terlaris (periode dipilih)</h3></div>
        <div className="card-body">
          {!report?.topProducts?.length ? <p className="muted">Belum ada penjualan lunas pada periode ini.</p> : (
            <div className="table-wrap"><table><thead><tr><th>Produk</th><th>Qty</th><th>Pendapatan</th></tr></thead><tbody>
              {report.topProducts.map(p => (<tr key={p.name}><td>{p.name}</td><td>{p.qty}</td><td>{formatRupiah(p.revenue)}</td></tr>))}
            </tbody></table></div>
          )}
        </div>
      </div>
    </div>
  );
}
