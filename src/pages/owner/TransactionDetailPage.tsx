import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Card, PageHeader, SampleNote, StatusBadge } from "../../components/ui";
import { useApp } from "../../context/AppContext";
import { formatRupiah } from "../../data/sampleData";

export function TransactionDetailPage() {
  const { id } = useParams();
  const { transactionList, updateTransactionStatus, apiOnline } = useApp();
  const [message, setMessage] = useState("");
  const transaction = transactionList.find(
    (item) => item.id.replace("#", "") === id,
  );

  if (!transaction) {
    return (
      <div className="note note-warning">
        Transaksi tidak ditemukan. <Link to="/owner/transactions">Kembali ke riwayat</Link>
      </div>
    );
  }

  const markDone = () => {
    if (transaction.orderStatus === "Selesai") {
      setMessage("Transaksi ini sudah berstatus Selesai.");
      return;
    }
    updateTransactionStatus(transaction.id, "Selesai");
    setMessage(
      apiOnline
        ? "Status pesanan diperbarui menjadi Selesai di database SQLite."
        : "Status pesanan diperbarui menjadi Selesai di sesi browser ini.",
    );
  };

  return (
    <>
      <PageHeader
        eyebrow="Detail transaksi"
        title={`Detail ${transaction.id}`}
        description={transaction.date}
        action={<Link to="/owner/transactions" className="btn">← Kembali ke Riwayat</Link>}
      />

      <div className="grid-2">
        <Card title="Informasi Transaksi">
          <div className="info-row"><span className="muted">Pelanggan</span><strong>{transaction.customer}</strong></div>
          <div className="info-row"><span className="muted">Kanal</span><strong>{transaction.channel}</strong></div>
          <div className="info-row"><span className="muted">Produk</span><strong>{transaction.items}</strong></div>
          <div className="info-row"><span className="muted">Metode bayar</span><strong>{transaction.payment}</strong></div>
          <div className="info-row"><span className="muted">Status bayar</span><StatusBadge status={transaction.paymentStatus} /></div>
          <div className="info-row"><span className="muted">Status pesanan</span><StatusBadge status={transaction.orderStatus} /></div>
          <div className="total-row"><span>Total Pembayaran</span><strong>{formatRupiah(transaction.total)}</strong></div>
          <div className="row" style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-primary" onClick={markDone}>
              Tandai Selesai
            </button>
            <button type="button" className="btn" onClick={() => window.print()}>
              Cetak Struk
            </button>
          </div>
        </Card>

        <div className="stack">
          <Card title="Riwayat Perubahan">
            <div className="small muted">
              Setiap penyesuaian seharusnya tercatat, bukan mengubah data lama secara diam-diam.
            </div>
            <div className="info-row"><span>{transaction.date}</span><strong>Pesanan dibuat</strong></div>
            <div className="info-row"><span>+1 menit</span><strong>Pembayaran dikonfirmasi</strong></div>
            <div className="info-row"><span>+2 menit</span><strong>Status diubah ke {transaction.orderStatus}</strong></div>
            {message && (
              <div className="info-row"><span>Baru saja</span><strong>{message}</strong></div>
            )}
          </Card>

          <Card title="Pengurangan Stok">
            <div className="small muted">
              Stok dipotong otomatis setelah pembayaran berhasil sesuai resep dan jumlah produk.
            </div>
            <Link to="/owner/stock-history" className="btn btn-small" style={{ marginTop: 12 }}>
              Lihat Riwayat Stok
            </Link>
          </Card>
        </div>
      </div>

      <div style={{ marginTop: 18 }}>
        <SampleNote>
          {message ??
            (apiOnline
              ? "Aksi transaksi tersimpan di database SQLite. Cetak Struk memakai dialog cetak bawaan browser."
              : "Aksi transaksi berjalan di browser sebagai prototype. Cetak Struk memakai dialog cetak bawaan browser.")}
        </SampleNote>
      </div>
    </>
  );
}
