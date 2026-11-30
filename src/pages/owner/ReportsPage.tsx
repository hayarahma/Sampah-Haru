import { useState } from "react";
import { Link } from "react-router-dom";
import { formatRupiah } from "../../data/sampleData";
import { SampleNote } from "../../components/ui";

const periods = ["Hari Ini", "7 Hari Terakhir", "30 Hari Terakhir", "Bulan November 2026"] as const;
type Period = (typeof periods)[number];

const periodNotes: Record<Period, string> = {
  "Hari Ini": "Periode: 26 Nov 2026 • Customer Web",
  "7 Hari Terakhir": "Periode: 20–26 Nov 2026 • Customer Web",
  "30 Hari Terakhir": "Periode: 28 Okt–26 Nov 2026 • Customer Web",
  "Bulan November 2026": "Periode: 1–30 Nov 2026 • Customer Web",
};

const kpis = [
  {
    label: "Total Pendapatan",
    delta: "+18,4%",
    tone: "ok" as const,
    value: "Rp 15.840.000",
    sub: "939 cup terjual di POS & Customer Web",
  },
  {
    label: "Total HPP Bahan Baku",
    delta: "39% Omzet",
    tone: "info" as const,
    value: "Rp 6.177.600",
    sub: "Dihitung dari pemakaian resep aktual",
  },
  {
    label: "Laba Kotor Bersih",
    delta: "Margin 61%",
    tone: "ok" as const,
    value: "Rp 9.662.400",
    sub: "Setelah dikurangi biaya bahan baku & promo",
  },
  {
    label: "Porsi Customer Web",
    delta: "35,5%",
    tone: "warning" as const,
    value: "Rp 5.620.000",
    sub: "324 transaksi offline (rata-rata Rp 17.345)",
  },
];

const channels = [
  { label: "Customer Version (Offline Order)", value: "Rp 15.840.000 (100%)", width: 100, tone: "sage" },
  { label: "Pembayaran QRIS Instant", value: "Rp 9.820.800 (62,0%)", width: 62, tone: "blue" },
  { label: "Pembayaran Tunai & Debit", value: "Rp 6.019.200 (38,0%)", width: 38, tone: "amber" },
];

const products = [
  ["Kopi Susu Gula Aren", 230, 3680000, "59,7%"],
  ["Butterscotch Latte", 118, 2124000, "62,9%"],
  ["Orangecano", 186, 2604000, "62,2%"],
  ["Bananacano", 142, 1988000, "57,9%"],
] as const;

const daily = [
  ["26 Nov 2026", "32 transaksi", "16 transaksi", 2480000, 967200, 1512800],
  ["25 Nov 2026", "44 transaksi", "22 transaksi", 2910000, 1134900, 1775100],
  ["24 Nov 2026", "39 transaksi", "19 transaksi", 2610000, 1017900, 1592100],
] as const;

export function ReportsPage() {
  const [period, setPeriod] = useState<Period>("7 Hari Terakhir");

  return (
    <div className="pen-page pen-reports">
      <div className="reports-v2-toolbar">
        <div className="reports-v2-filters">
          {periods.map((item) => (
            <button
              type="button"
              key={item}
              className={`reports-v2-chip ${period === item ? "active" : ""}`}
              onClick={() => setPeriod(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <span className="reports-v2-period">{periodNotes[period]}</span>
      </div>

      <div className="reports-v2-kpis">
        {kpis.map((kpi) => (
          <article className="reports-v2-kpi" key={kpi.label}>
            <div className="reports-v2-kpi-top">
              <span>{kpi.label}</span>
              <span className={`reports-v2-delta delta-${kpi.tone}`}>{kpi.delta}</span>
            </div>
            <strong>{kpi.value}</strong>
            <small>{kpi.sub}</small>
          </article>
        ))}
      </div>

      <div className="reports-v2-grid">
        <section className="pen-card reports-v2-breakdown">
          <div className="pen-card-head">
            <h3>Kontribusi Channel &amp; Metode Pembayaran</h3>
          </div>
          <div className="reports-v2-bars">
            {channels.map((channel) => (
              <div className="reports-v2-bar-group" key={channel.label}>
                <div className="reports-v2-bar-label">
                  <span>{channel.label}</span>
                  <strong>{channel.value}</strong>
                </div>
                <div className="reports-v2-bar-track">
                  <span
                    className={`reports-v2-bar-fill bar-${channel.tone}`}
                    style={{ width: `${channel.width}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="pen-card reports-v2-top-products">
          <div className="pen-card-head">
            <h3>Peringkat Menu Terlaris Sampaharu Coffee</h3>
            <Link to="/owner/transactions" className="small strong">
              Lihat Transaksi →
            </Link>
          </div>
          <div className="table-wrap">
            <table className="reports-v2-table">
              <thead>
                <tr>
                  <th>Menu</th>
                  <th>Terjual</th>
                  <th>Omzet</th>
                  <th>Margin</th>
                </tr>
              </thead>
              <tbody>
                {products.map(([name, qty, omzet, margin], index) => {
                  const tone = Number.parseFloat(margin.replace(",", ".")) >= 60 ? "ok" : "warning";
                  return (
                    <tr key={name}>
                      <td className="strong">{index + 1}. {name}</td>
                      <td>{qty} cup</td>
                      <td className="strong">{formatRupiah(omzet)}</td>
                      <td>
                        <span className={`reports-v2-margin margin-${tone}`}>
                          <i /> {margin}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="pen-card reports-v2-daily">
        <div className="pen-card-head">
          <h3>Rekap Penjualan Harian</h3>
        </div>
        <div className="table-wrap">
          <table className="reports-v2-table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Order Offline</th>
                <th>Order Customer Web</th>
                <th>Omzet Kotor</th>
                <th>HPP Bahan</th>
                <th>Laba Kotor</th>
              </tr>
            </thead>
            <tbody>
              {daily.map(([date, online, web, omzet, hpp, profit]) => (
                <tr key={date}>
                  <td className="strong">{date}</td>
                  <td>{online}</td>
                  <td>{web}</td>
                  <td>{formatRupiah(omzet)}</td>
                  <td>{formatRupiah(hpp)}</td>
                  <td className="reports-v2-profit">{formatRupiah(profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <SampleNote>
          Angka pada halaman ini memakai data contoh. Filter periode mengubah label periode, bukan
          data transaksi SQLite yang tersimpan di halaman Riwayat Transaksi.
        </SampleNote>
      </section>
    </div>
  );
}
