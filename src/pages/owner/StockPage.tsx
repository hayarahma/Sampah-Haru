import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, PageHeader, SampleNote, StatusBadge } from "../../components/ui";
import { useApp } from "../../context/AppContext";
import { formatRupiah, getStockStatus, stockBadgeClass } from "../../data/sampleData";

export function StockPage() {
  const { stock, adjustStock, recordMovement, apiOnline } = useApp();
  const [selectedId, setSelectedId] = useState(stock[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");

  const alerts = stock.filter((item) => getStockStatus(item) !== "Aman");
  const critical = stock.filter((item) => getStockStatus(item) === "Kritis");
  const low = stock.filter((item) => getStockStatus(item) === "Menipis");

  const saveAdjustment = () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value === 0) {
      setMessage("Masukkan jumlah penyesuaian yang valid, misalnya +500 atau -120.");
      return;
    }
    adjustStock(selectedId, value);
    recordMovement({
      id: `SM-OPNAME-${Date.now()}`,
      time: "Baru saja",
      ingredientId: selectedId,
      change: value,
      source: "Opname",
      note: "Penyesuaian manual dari halaman stok",
    });
    setMessage(
      apiOnline
        ? "Penyesuaian stok tersimpan di database SQLite dan tercatat di riwayat."
        : "Penyesuaian stok tersimpan dan tercatat di riwayat pada sesi browser ini.",
    );
    setAmount("");
  };

  return (
    <>
      <PageHeader
        eyebrow="Persediaan"
        title="Manajemen Stok Bahan Baku"
        description="Pantau stok, Safety Stock, Reorder Point, dan riwayat perubahan."
        action={<Link to="/owner/stock-history" className="btn">Lihat Riwayat Stok</Link>}
      />

      <div className="alert-banner">
        <div>
          <strong>{alerts.length > 0 ? "Peringatan stok aktif" : "Stok dalam kondisi aman"}</strong>
          <div className="small">
            {alerts.length > 0
              ? `${alerts.map((item) => item.name).join(", ")} memerlukan perhatian.`
              : "Belum ada bahan di bawah Reorder Point."}
          </div>
        </div>
        <Link to="/owner/stock-alert" className="btn btn-small">Lihat Detail</Link>
      </div>

      <div style={{ marginTop: 20 }}>
        <Card
          title="Tabel Inventori Bahan Baku"
          action={<Link to="/owner/analysis" className="small strong">Analisis EOQ →</Link>}
        >
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Bahan Baku</th>
                  <th>Stok</th>
                  <th>Pakai/Hari</th>
                  <th>Safety Stock</th>
                  <th>ROP</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {stock.map((item) => {
                  const status = getStockStatus(item);
                  return (
                    <tr key={item.id}>
                      <td>{item.name}</td>
                      <td className="mono">{item.stock} {item.unit}</td>
                      <td className="mono">{item.dailyUse} {item.unit}</td>
                      <td className="mono">{item.safetyStock} {item.unit}</td>
                      <td className="mono">{item.rop} {item.unit}</td>
                      <td>
                        <Link to="/owner/stock-alert" className={stockBadgeClass(status)}>
                          {status}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid-2" style={{ marginTop: 20 }}>
        <Card title="Penyesuaian Stok Cepat">
          <div className="field">
            <label>Bahan Baku</label>
            <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
              {stock.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Jumlah</label>
            <input
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="Contoh: +500 / -120"
            />
          </div>
          <div className="row">
            <button type="button" className="btn btn-primary" onClick={saveAdjustment}>
              Simpan Opname
            </button>
            <Link to="/owner/purchase-orders" className="btn">Buat PO Sekarang</Link>
          </div>
          <SampleNote>
            {message ??
              (apiOnline
                ? "Penyesuaian manual tersimpan di database SQLite dan otomatis tercatat di riwayat stok."
                : "Penyesuaian manual tersimpan di sesi browser ini dan otomatis tercatat di riwayat stok.")}
          </SampleNote>
        </Card>

        <Card title="Ringkasan Nilai Persediaan">
          <div className="small muted">Estimasi nilai berdasarkan data contoh.</div>
          <div className="info-row"><span>Total bahan Dipantau</span><strong>{stock.length} item</strong></div>
          <div className="info-row"><span>Bahan kritis</span><StatusBadge status={critical.length > 0 ? "Kritis" : "Aman"} /></div>
          <div className="info-row"><span>Bahan menipis</span><StatusBadge status={low.length > 0 ? "Menipis" : "Aman"} /></div>
          <div className="total-row"><span>Estimasi nilai</span><strong>{formatRupiah(12450000)}</strong></div>
        </Card>
      </div>
    </>
  );
}
