import { Link } from "react-router-dom";
import { Card, PageHeader, StatusBadge } from "../../components/ui";
import { useApp } from "../../context/AppContext";
import { getStockStatus } from "../../data/sampleData";

export function StockAlertPage() {
  const { stock } = useApp();
  const alerts = stock.filter((item) => getStockStatus(item) !== "Aman");

  return (
    <>
      <PageHeader
        eyebrow="Peringatan stok"
        title="Detail Peringatan Stok"
        description="Alasan peringatan dan rekomendasi tindakan."
        action={<Link to="/owner/stock" className="btn">← Kembali ke Stok</Link>}
      />

      <div className="grid-2">
        {alerts.map((item) => {
          const status = getStockStatus(item);
          return (
            <Card
              key={item.id}
              title={item.name}
              action={<StatusBadge status={status} />}
            >
              <div className="info-row"><span className="muted">Stok saat ini</span><strong>{item.stock} {item.unit}</strong></div>
              <div className="info-row"><span className="muted">Safety Stock</span><strong>{item.safetyStock} {item.unit}</strong></div>
              <div className="info-row"><span className="muted">Reorder Point</span><strong>{item.rop} {item.unit}</strong></div>
              <div className="info-row"><span className="muted">Pakai per hari</span><strong>{item.dailyUse} {item.unit}</strong></div>
              <div className="info-row"><span className="muted">Supplier</span><strong>{item.supplier}</strong></div>
              <div className={status === "Kritis" ? "note note-danger" : "note note-warning"}>
                {status === "Kritis"
                  ? `Stok berada di bawah Safety Stock. Menu yang memakai bahan ini berisiko tidak dapat diproduksi.`
                  : `Stok mendekati batas pemesanan kembali. Siapkan Purchase Order sebelum stok kritis.`}
              </div>
              <div className="note">
                Rekomendasi: buat PO ke supplier, lalu lakukan penyesuaian stok setelah barang
                diterima dan diverifikasi.
              </div>
              <div className="row">
                <Link to="/owner/stock" className="btn btn-small">Sesuaikan Stok</Link>
                <Link to="/owner/purchase-orders" className="btn btn-small">Buat PO</Link>
              </div>
            </Card>
          );
        })}
      </div>

      <div style={{ marginTop: 20 }}>
        <Card title="Arti Indikator Warna">
          <div className="grid-3">
            <div><span className="badge badge-ok">Hijau</span><p className="small muted">Stok di atas ROP.</p></div>
            <div><span className="badge badge-warn">Kuning</span><p className="small muted">Stok antara SS dan ROP.</p></div>
            <div><span className="badge badge-danger">Merah</span><p className="small muted">Stok di bawah atau sama dengan SS.</p></div>
          </div>
        </Card>
      </div>
    </>
  );
}
