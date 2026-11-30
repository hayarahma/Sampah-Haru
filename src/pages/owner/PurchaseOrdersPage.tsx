import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, PageHeader, SampleNote, StatusBadge } from "../../components/ui";
import { useApp } from "../../context/AppContext";
import { formatRupiah, type ResellerShipment } from "../../data/sampleData";

const receivedStock: Record<
  string,
  { ingredientId: string; amount: number; unit: string }
> = {
  "#PO-089": { ingredientId: "gula", amount: 3000, unit: "ml" },
  "#PO-088": { ingredientId: "pisang", amount: 3000, unit: "ml" },
  "#PO-087": { ingredientId: "susu", amount: 24000, unit: "ml" },
};

type ShipmentForm = Omit<ResellerShipment, "id">;

const emptyShipment = (): ShipmentForm => ({
  reseller: "",
  item: "",
  amount: 1,
  unit: "cup",
  shippedAt: new Date().toISOString().slice(0, 10),
  status: "Dikirim",
});

export function PurchaseOrdersPage() {
  const {
    poList,
    resellerShipments,
    updatePOStatus,
    adjustStock,
    recordMovement,
    addResellerShipment,
    apiOnline,
  } = useApp();
  const [message, setMessage] = useState("");
  const [shipment, setShipment] = useState<ShipmentForm>(emptyShipment);
  const [savingShipment, setSavingShipment] = useState(false);

  const sendDraft = () => {
    const draft = poList.find((item) => item.status === "Draf");
    if (!draft) {
      setMessage("Tidak ada Purchase Order berstatus Draf.");
      return;
    }
    updatePOStatus(draft.id, "Dikirim");
    setMessage(
      apiOnline
        ? `${draft.id} ditandai dikirim di database SQLite.`
        : `${draft.id} dikirim ke supplier pada sesi browser ini.`,
    );
  };

  const receiveOrder = () => {
    const sent = poList.find((item) => item.status === "Dikirim");
    if (!sent) {
      setMessage("Tidak ada Purchase Order berstatus Dikirim.");
      return;
    }
    updatePOStatus(sent.id, "Diterima");
    const detail = receivedStock[sent.id];
    if (detail && !apiOnline) {
      void adjustStock(detail.ingredientId, detail.amount);
      recordMovement({
        id: `SM-PO-${Date.now()}`,
        time: "Baru saja",
        ingredientId: detail.ingredientId,
        change: detail.amount,
        source: sent.id,
        note: `Stok diterima dari supplier (${detail.amount} ${detail.unit})`,
      });
    }
    setMessage(
      apiOnline
        ? `${sent.id} diterima. Status dan stok tersimpan di database SQLite.`
        : `${sent.id} diterima. Stok terkait bertambah di sesi browser ini.`,
    );
  };

  const saveShipment = async () => {
    if (!shipment.reseller.trim() || !shipment.item.trim() || !shipment.shippedAt) {
      setMessage("Lengkapi reseller, barang, dan tanggal kirim.");
      return;
    }
    setSavingShipment(true);
    try {
      await addResellerShipment({
        ...shipment,
        reseller: shipment.reseller.trim(),
        item: shipment.item.trim(),
      });
      setShipment(emptyShipment());
      setMessage(
        apiOnline
          ? `Pengiriman ke ${shipment.reseller.trim()} tersimpan di SQLite.`
          : `Pengiriman ke ${shipment.reseller.trim()} tersimpan di sesi browser.`,
      );
    } finally {
      setSavingShipment(false);
    }
  };

  const totalDikirim = resellerShipments.reduce((sum, item) => sum + item.amount, 0);

  return (
    <>
      <PageHeader
        eyebrow="Restock & Reseller"
        title="Restock & Reseller"
        description="Pantau pengadaan stok dari supplier dan jumlah barang yang dikirim ke reseller beserta tanggalnya."
        action={<Link to="/owner/stock" className="btn">Lihat Stok Bahan</Link>}
      />

      {message && (
        <div className="note note-success transaction-alert">
          <span>✅ {message}</span>
          <button type="button" onClick={() => setMessage("")}>
            Tutup
          </button>
        </div>
      )}

      <Card title="Daftar Purchase Order (Restock Supplier)">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>No. PO</th>
                <th>Supplier</th>
                <th>Item & Jumlah</th>
                <th>Total</th>
                <th>Estimasi Tiba</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {poList.map((po) => (
                <tr key={po.id}>
                  <td>{po.id}</td>
                  <td>{po.supplier}</td>
                  <td>{po.item}</td>
                  <td>{formatRupiah(po.total)}</td>
                  <td>{po.eta}</td>
                  <td><StatusBadge status={po.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <button type="button" className="btn btn-primary" onClick={sendDraft}>
            Kirim Purchase Order
          </button>
          <button type="button" className="btn" onClick={receiveOrder}>
            Konfirmasi Terima Barang
          </button>
        </div>
        <SampleNote>
          {apiOnline
            ? "Stok bertambah di database SQLite setelah barang diterima dan dikonfirmasi."
            : "Stok bertambah setelah barang diterima dan dikonfirmasi. Aksi berjalan di sesi browser ini."}
        </SampleNote>
      </Card>

      <Card
        title="Pengiriman Barang ke Reseller"
        action={<span className="badge badge-ok">Total {totalDikirim} cup</span>}
      >
        <div className="table-wrap">
          <table className="reseller-table">
            <thead>
              <tr>
                <th>No. Kirim</th>
                <th>Reseller</th>
                <th>Barang</th>
                <th>Jumlah Dikirim</th>
                <th>Tanggal Kirim</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {resellerShipments.map((item) => (
                <tr key={item.id}>
                  <td className="strong">{item.id}</td>
                  <td>{item.reseller}</td>
                  <td>{item.item}</td>
                  <td className="strong">
                    {item.amount} {item.unit}
                  </td>
                  <td>{item.shippedAt}</td>
                  <td><StatusBadge status={item.status} /></td>
                </tr>
              ))}
              {resellerShipments.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted">
                    Belum ada pengiriman ke reseller.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="reseller-form">
          <div className="field">
            <label>Reseller</label>
            <input
              value={shipment.reseller}
              onChange={(event) =>
                setShipment((current) => ({ ...current, reseller: event.target.value }))
              }
              placeholder="Nama reseller"
            />
          </div>
          <div className="field">
            <label>Barang</label>
            <input
              value={shipment.item}
              onChange={(event) =>
                setShipment((current) => ({ ...current, item: event.target.value }))
              }
              placeholder="Contoh: Kopi Susu Gula Aren"
            />
          </div>
          <div className="field">
            <label>Jumlah</label>
            <input
              type="number"
              min={1}
              value={shipment.amount}
              onChange={(event) =>
                setShipment((current) => ({
                  ...current,
                  amount: Number(event.target.value) || 1,
                }))
              }
            />
          </div>
          <div className="field">
            <label>Satuan</label>
            <select
              value={shipment.unit}
              onChange={(event) =>
                setShipment((current) => ({ ...current, unit: event.target.value }))
              }
            >
              <option value="cup">cup</option>
              <option value="ml">ml</option>
              <option value="gram">gram</option>
              <option value="pack">pack</option>
            </select>
          </div>
          <div className="field">
            <label>Tanggal Kirim</label>
            <input
              type="date"
              value={shipment.shippedAt}
              onChange={(event) =>
                setShipment((current) => ({ ...current, shippedAt: event.target.value }))
              }
            />
          </div>
          <div className="field">
            <label>Status</label>
            <select
              value={shipment.status}
              onChange={(event) =>
                setShipment((current) => ({
                  ...current,
                  status: event.target.value as ResellerShipment["status"],
                }))
              }
            >
              <option value="Dikirim">Dikirim</option>
              <option value="Diterima">Diterima</option>
            </select>
          </div>
          <div className="reseller-form-action">
            <button
              type="button"
              className="btn btn-primary"
              disabled={savingShipment}
              onClick={() => void saveShipment()}
            >
              {savingShipment ? "Menyimpan..." : "Tambah Pengiriman"}
            </button>
          </div>
        </div>
        <SampleNote>
          Data pengiriman reseller tersimpan di SQLite. Jumlah dan tanggal kirim dapat langsung
          dipantau oleh owner pada tabel ini.
        </SampleNote>
      </Card>
    </>
  );
}
