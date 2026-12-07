import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, Metric, PageHeader, StatusBadge } from "../../components/ui";
import { useApp, apiBase } from "../../context/AppContext";
import { formatRupiah, getStockStatus } from "../../data/sampleData";

type Report = { revenue:number; hpp:number|null; grossProfit:number|null; paidCount:number; ordersCount:number; avgOrder:number; series:{label:string;revenue:number;orders:number}[]; unknownHppCount:number; note:string };

export function DashboardPage() {
  const { productList, stock, transactionList } = useApp();
  const [report, setReport] = useState<Report | null>(null);
  const alerts = stock.filter((item) => getStockStatus(item) !== "Aman");
  const recent = transactionList.slice(0, 4);

  useEffect(() => {
    // load report from API (owner session token already attached by context api helper through a window fetch isn't available; use direct fetch with stored token)
    const token = localStorage.getItem("sampaharu.owner-token.v1");
    if (!token) return;
    fetch(`${apiBase}/owner/reports?period=7d`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.report) setReport(d.report); })
      .catch(() => {});
  }, [apiBase, transactionList.length]);

  const series = report?.series?.length ? report.series : [];
  const maxRev = Math.max(1, ...series.map(s=>s.revenue));

  return (
    <>
      <PageHeader
        eyebrow="Ringkasan"
        title="Dashboard Pemilik Bisnis"
        description="Ringkasan operasional berdasarkan data transaksi dan stok di database."
      />

      <div className="kpi-grid">
        <Metric label="Pendapatan (7 hari)" value={report ? formatRupiah(report.revenue) : "Rp 0"} note={report ? `${report.paidCount} transaksi lunas` : "Memuat..."} />
        <Metric label="Transaksi (7 hari)" value={report ? String(report.ordersCount) : "0"} note={report ? `Rata-rata ${formatRupiah(report.avgOrder)}` : "-"} />
        <Metric label="Produk aktif" value={String(productList.filter(p=>p.available).length)} note={`dari ${productList.length} produk`} />
        <Metric label="Peringatan stok" value={String(alerts.length)} note="Perlu tindak lanjut" />
      </div>

      {alerts.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <div className="alert-banner">
            <div className="alert-icon">!</div>
            <div style={{ flex: 1 }}>
              <strong>Peringatan Stok</strong>
              <p style={{ marginTop: 4, fontSize: 13, opacity: 0.85 }}>
                {alerts.slice(0, 3).map((a) => `${a.name} (${a.stock} ${a.unit})`).join(", ")}.
              </p>
            </div>
            <Link to="/owner/stock" className="btn btn-primary btn-small">Lihat</Link>
          </div>
        </div>
      )}

      <div className="grid-2" style={{ marginTop: 20 }}>
        <Card title="Grafik Penjualan (7 hari)" action={<Link to="/owner/reports" className="btn btn-small">Detail</Link>}>
          {series.length === 0 ? <p className="muted">Belum ada data penjualan.</p> : (
            <div className="chart">
              {series.map((s) => (
                <div key={s.label} className="bar-wrap">
                  <div className="bar-value">{s.revenue > 0 ? Math.round(s.revenue/1000) + "k" : "0"}</div>
                  <div className="bar" style={{ height: `${Math.max(4, (s.revenue / maxRev) * 180)}px` }} />
                  <div className="bar-label">{s.label}</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Transaksi Terakhir" action={<Link to="/owner/transactions" className="btn btn-small">Semua</Link>}>
          {recent.length === 0 ? <p className="muted">Belum ada transaksi.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>ID</th><th>Pelanggan</th><th>Total</th><th>Status</th></tr></thead>
                <tbody>
                  {recent.map((tx) => (
                    <tr key={tx.id}>
                      <td className="strong">{tx.id}</td>
                      <td>{tx.customer}</td>
                      <td>{formatRupiah(tx.total)}</td>
                      <td><StatusBadge status={tx.orderStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div style={{ marginTop: 20 }}>
        <Card title="Status Stok Bahan Baku" action={<Link to="/owner/stock-alerts" className="btn btn-small">Peringatan</Link>}>
          {stock.length === 0 ? <p className="muted">Belum ada data bahan baku.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Bahan</th><th>Stok</th><th>Safety</th><th>ROP</th><th>Status</th></tr></thead>
                <tbody>
                  {stock.map((item) => (
                    <tr key={item.id}>
                      <td>{item.name}</td><td>{item.stock} {item.unit}</td><td>{item.safetyStock}</td><td>{item.rop}</td>
                      <td><StatusBadge status={getStockStatus(item)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {report?.unknownHppCount ? <p className="small muted" style={{marginTop:10}}>Catatan: {report.note}</p> : null}
        </Card>
      </div>
    </>
  );
}
