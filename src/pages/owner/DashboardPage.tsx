import { Link } from "react-router-dom";
import { Card, Metric, PageHeader, SampleNote, StatusBadge } from "../../components/ui";
import { useApp } from "../../context/AppContext";
import { formatRupiah, getStockStatus } from "../../data/sampleData";

const chart = [
  ["Sen", 18],
  ["Sel", 20],
  ["Rab", 19],
  ["Kam", 23],
  ["Jum", 26],
  ["Sab", 29],
  ["Min", 25],
] as const;

export function DashboardPage() {
  const { productList, stock, transactionList } = useApp();
  const alerts = stock.filter((item) => getStockStatus(item) !== "Aman");

  return (
    <>
      <PageHeader
        eyebrow="Ringkasan"
        title="Dashboard Pemilik Bisnis"
        description="Ringkasan operasional, omzet, dan status stok Sampaharu Coffee."
      />

      <div className="kpi-grid">
        <Metric label="Omzet hari ini" value="Rp 2.950.000" note="+12% dari kemarin" />
        <Metric label="Transaksi" value="48" note="Customer Version" />
        <Metric label="Produk aktif" value={String(productList.length)} note="Sinkron ke customer" />
        <Metric label="Peringatan stok" value={String(alerts.length)} note="Perlu tindak lanjut" />
      </div>

      <div style={{ marginTop: 20 }}>
        <div className="alert-banner">
          <div>
            <strong>{alerts.length} bahan memerlukan perhatian</strong>
            <div className="small">
              {alerts.length > 0
                ? `${alerts.map((item) => item.name).join(", ")} berada di bawah Safety Stock.`
                : "Belum ada peringatan stok aktif."}
            </div>
          </div>
          <Link to="/owner/stock-alert" className="btn btn-small">
            Lihat Detail Peringatan
          </Link>
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 20 }}>
        <Card
          title="Grafik Penjualan 7 Hari"
          action={<Link to="/owner/reports" className="small strong">Lihat Laporan →</Link>}
        >
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              gap: 10,
              height: 180,
              paddingTop: 10,
            }}
          >
            {chart.map(([day, value]) => (
              <div key={day} style={{ flex: 1, textAlign: "center" }}>
                <div
                  style={{
                    height: value * 5,
                    background: "var(--brand-green)",
                    borderRadius: "6px 6px 0 0",
                    margin: "0 auto 6px",
                    width: "60%",
                  }}
                />
                <div className="tiny muted">{day}</div>
              </div>
            ))}
          </div>
          <div className="small muted">Total contoh: {formatRupiah(15840000)}</div>
        </Card>

        <Card
          title="Status Bahan Baku"
          action={<Link to="/owner/stock" className="small strong">Kelola Stok →</Link>}
        >
          {stock.slice(0, 4).map((item) => (
            <Link
              to="/owner/stock-alert"
              key={item.id}
              className="info-row"
              style={{ color: "inherit" }}
            >
              <span>
                <strong>{item.name}</strong>
                <br />
                <span className="muted small">
                  {item.stock} {item.unit} • SS {item.safetyStock} {item.unit}
                </span>
              </span>
              <StatusBadge status={getStockStatus(item)} />
            </Link>
          ))}
        </Card>
      </div>

      <div style={{ marginTop: 20 }}>
        <Card
          title="Transaksi Terbaru"
          action={<Link to="/owner/transactions" className="small strong">Lihat Semua →</Link>}
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Pelanggan</th>
                  <th>Metode</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {transactionList.slice(0, 4).map((transaction) => (
                  <tr key={transaction.id}>
                    <td>
                      <Link to={`/owner/transaction/${transaction.id.replace("#", "")}`}>
                        {transaction.id}
                      </Link>
                    </td>
                    <td>{transaction.customer}</td>
                    <td>{transaction.payment}</td>
                    <td>{formatRupiah(transaction.total)}</td>
                    <td><StatusBadge status={transaction.orderStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <SampleNote>
            Dashboard hanya ringkasan. Setiap kartu dan tombol di atas membuka halaman detail
            yang sesuai.
          </SampleNote>
        </Card>
      </div>
    </>
  );
}
