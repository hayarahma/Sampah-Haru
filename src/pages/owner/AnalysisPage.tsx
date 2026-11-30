import { Link } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { SampleNote } from "../../components/ui";

type Tone = "danger" | "warning" | "ok";

const targets = [
  { id: "gula", short: "Gula Aren Cair", eoq: 5000, unit: "ml", leadTime: "2 hari" },
  { id: "pisang", short: "Puree Pisang", eoq: 3000, unit: "ml", leadTime: "2 hari" },
  { id: "susu", short: "Susu Fresh Milk", eoq: 24000, unit: "ml", leadTime: "2 hari" },
  { id: "jeruk", short: "Konsentrat Jeruk", eoq: 4000, unit: "ml", leadTime: "2 hari" },
  { id: "kopi", short: "Biji Kopi Blend", eoq: 10000, unit: "g", leadTime: "1 hari" },
] as const;

const number = (value: number) => value.toLocaleString("id-ID");

export function AnalysisPage() {
  const { stock } = useApp();

  const rows = targets.map((target) => {
    const item = stock.find((ingredient) => ingredient.id === target.id);
    const current = item?.stock ?? 0;
    const safetyStock = item?.safetyStock ?? 0;
    const rop = item?.rop ?? 0;
    const dailyUse = item?.dailyUse ?? 0;
    const ratio = Math.min(100, Math.round((current / target.eoq) * 100));
    const ssPosition = Math.min(100, Math.round((safetyStock / target.eoq) * 100));
    const ropPosition = Math.min(100, Math.round((rop / target.eoq) * 100));
    const tone: Tone = current < safetyStock ? "danger" : current < rop ? "warning" : "ok";
    const status =
      tone === "danger" ? "Di bawah SS!" : tone === "warning" ? "Di bawah ROP" : "Aman di atas ROP";
    const recommendation =
      tone === "ok" ? "Stok Aman" : `Order ${number(target.eoq)} ${target.unit}`;

    return {
      target,
      item,
      current,
      safetyStock,
      rop,
      dailyUse,
      ratio,
      ssPosition,
      ropPosition,
      tone,
      status,
      recommendation,
    };
  });

  const critical = rows.filter((row) => row.tone === "danger");
  const belowRop = rows.filter((row) => row.tone !== "ok");

  return (
    <div className="pen-page pen-analysis">
      <div className="pen-formula-grid">
        <article className="pen-formula-card pen-formula-neutral">
          <div className="pen-formula-head">
            <h3>EOQ (Economic Order Quantity)</h3>
            <span className="pen-formula-icon">√</span>
          </div>
          <p className="pen-formula">√(2 × Permintaan × Biaya Pesan / Biaya Simpan)</p>
          <strong className="pen-formula-value">Rp 4.850.000</strong>
          <span className="pen-formula-sub">Total estimasi nilai order optimal periode ini</span>
        </article>

        <article className="pen-formula-card pen-formula-danger">
          <div className="pen-formula-head">
            <h3>Safety Stock (Stok Pengaman)</h3>
            <span className="pen-formula-icon">!</span>
          </div>
          <p className="pen-formula">(Pemakaian Maks - Rata-rata) × Lead Time</p>
          <strong className="pen-formula-value">{critical.length} Bahan Kritis</strong>
          <span className="pen-formula-sub">
            {critical.map((row) => row.target.short).join(" & ") || "Tidak ada"} butuh pengaman segera
          </span>
        </article>

        <article className="pen-formula-card pen-formula-warning">
          <div className="pen-formula-head">
            <h3>ROP (Reorder Point)</h3>
            <span className="pen-formula-icon">↻</span>
          </div>
          <p className="pen-formula">(Pemakaian Harian × Lead Time) + Safety Stock</p>
          <strong className="pen-formula-value">{belowRop.length} Bahan ≤ ROP</strong>
          <span className="pen-formula-sub">Sistem siap membuat draf Purchase Order otomatis</span>
        </article>
      </div>

      <section className="pen-card pen-chart-card">
        <div className="pen-card-head">
          <h3>Grafik Perbandingan Stok Aktual vs Safety Stock, ROP &amp; Target EOQ</h3>
          <div className="pen-chart-legend">
            <span><i className="pen-legend-dot legend-actual" /> Stok Aktual</span>
            <span><i className="pen-legend-dot legend-ss" /> Safety Stock</span>
            <span><i className="pen-legend-dot legend-rop" /> ROP</span>
            <span><i className="pen-legend-dot legend-eoq" /> Target EOQ</span>
          </div>
        </div>

        <div className="pen-chart-rows">
          {rows.map((row) => (
            <div className="pen-chart-row" key={row.target.id}>
              <span className="pen-chart-label">
                {row.target.short} ({number(row.current)} / EOQ {number(row.target.eoq)} {row.target.unit})
              </span>
              <div className="pen-chart-track">
                <div className={`pen-chart-bar pen-bar-${row.tone}`} style={{ width: `${row.ratio}%` }} />
                <span className="pen-chart-marker marker-ss" style={{ left: `${row.ssPosition}%` }} />
                <span className="pen-chart-marker marker-rop" style={{ left: `${row.ropPosition}%` }} />
              </div>
              <span className={`pen-chart-pct pen-text-${row.tone}`}>
                {row.ratio}% ({row.status})
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="pen-card pen-table-card">
        <div className="pen-card-head">
          <h3>Parameter EOQ, Safety Stock, ROP &amp; Rekomendasi Pembelian</h3>
          <Link to="/owner/analysis-detail" className="btn btn-small">
            Detail Perhitungan →
          </Link>
        </div>
        <div className="table-wrap">
          <table className="pen-analysis-table">
            <thead>
              <tr>
                <th>Bahan Baku</th>
                <th>Kebutuhan / Bln</th>
                <th>Lead Time</th>
                <th>Safety Stock</th>
                <th>ROP</th>
                <th>EOQ Optimal</th>
                <th>Rekomendasi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.target.id}>
                  <td className="strong">{row.item?.name ?? row.target.short}</td>
                  <td>{number(row.dailyUse * 30)} {row.target.unit}</td>
                  <td>{row.target.leadTime}</td>
                  <td>{number(row.safetyStock)} {row.target.unit}</td>
                  <td>{number(row.rop)} {row.target.unit}</td>
                  <td className="strong">{number(row.target.eoq)} {row.target.unit}</td>
                  <td>
                    <span className={`pen-rec-badge pen-rec-${row.tone}`}>
                      <i /> {row.recommendation}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <SampleNote>
          Stok aktual berasal dari SQLite. EOQ, Safety Stock, ROP, dan rekomendasi pada tabel ini
          adalah contoh perhitungan untuk keperluan simulasi Owner.
        </SampleNote>
      </section>
    </div>
  );
}
