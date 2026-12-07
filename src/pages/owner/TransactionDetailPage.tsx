import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Card, PageHeader, StatusBadge } from "../../components/ui";
import { useApp, ownerVerifyPayment, fetchOwnerPaymentProofBlob } from "../../context/AppContext";
import { formatRupiah } from "../../data/sampleData";

export function TransactionDetailPage() {
  const { id } = useParams();
  const { transactionList, updateTransactionStatus, apiOnline, refresh } = useApp();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [proofUrl, setProofUrl] = useState("");
  const transaction = transactionList.find((item) => item.id.replace("#", "") === id);

  if (!transaction) {
    return (
      <div className="note note-warning">
        Transaksi tidak ditemukan. <Link to="/owner/transactions">Kembali ke riwayat</Link>
      </div>
    );
  }

  const markDone = () => {
    if (transaction.orderStatus === "Selesai") { setMessage("Transaksi ini sudah berstatus Selesai."); return; }
    updateTransactionStatus(transaction.id, "Selesai");
    setMessage(apiOnline ? "Status pesanan diperbarui menjadi Selesai." : "Status diperbarui (mode lokal).");
  };

  return (
    <>
      <PageHeader
        eyebrow="Detail transaksi"
        title={`Detail ${transaction.id}`}
        description="Rincian pesanan, pembayaran, bukti transfer, dan pengurangan stok."
        action={<Link to="/owner/transactions" className="btn">← Kembali</Link>}
      />

      {message && <div className="note" style={{marginBottom:16}}>{message}</div>}

      <div className="grid-2">
        <Card title="Ringkasan">
          <div className="info-row"><span>ID</span><strong>{transaction.id}</strong></div>
          <div className="info-row"><span>Tanggal</span><strong>{transaction.date}</strong></div>
          <div className="info-row"><span>Pelanggan</span><strong>{transaction.customer}</strong></div>
          <div className="info-row"><span>No. WhatsApp</span><strong>{transaction.phone || "-"}</strong></div>
          <div className="info-row"><span>Channel</span><strong>{transaction.channel}</strong></div>
          <div className="info-row"><span>Metode bayar</span><strong>{transaction.payment}</strong></div>
          <div className="info-row"><span>Status bayar</span><StatusBadge status={transaction.paymentStatus} /></div>
          <div className="info-row"><span>Status pesanan</span><StatusBadge status={transaction.orderStatus} /></div>
          <div className="info-row"><span>Total</span><strong>{formatRupiah(transaction.total)}</strong></div>
          <div className="info-row"><span>Bukti transfer</span><strong>{transaction.paymentProofStatus === 'pending' ? 'Menunggu verifikasi' : transaction.paymentProofStatus === 'approved' ? 'Disetujui' : transaction.paymentProofStatus === 'rejected' ? 'Ditolak' : 'Belum ada'}</strong></div>
          {transaction.paymentRejectionReason && <div className="info-row"><span>Alasan tolak</span><strong>{transaction.paymentRejectionReason}</strong></div>}
        </Card>

        <div className="stack">
          <Card title="Aksi Cepat">
            <div className="btn-row">
              <button className="btn" onClick={() => window.print()}>Cetak Struk</button>
              <button className="btn btn-primary" onClick={markDone}>Tandai Selesai</button>
            </div>
            <p className="small muted" style={{marginTop:10}}>Perubahan status disimpan ke database dan terlihat oleh customer.</p>
          </Card>

          <Card title="Pengurangan Stok">
            <div className="small muted">Stok dipotong otomatis setelah pembayaran terverifikasi/lunas sesuai resep. Jika dibatalkan setelah dipotong, sistem mengembalikan stok (idempotent).</div>
            <Link to="/owner/stock-history" className="btn btn-small" style={{ marginTop: 12 }}>Lihat Riwayat Stok</Link>
          </Card>
        </div>
      </div>

      <div style={{ marginTop: 20 }}>
        <Card title="Item Pesanan">
          <div className="table-wrap"><table><thead><tr><th>Item</th><th>Opsi</th><th>Qty</th><th>Subtotal</th></tr></thead><tbody>
            {(transaction.itemsJson ?? []).map((line, index) => (
              <tr key={index}><td>{line.name}</td><td className="muted small">{line.options}</td><td>{line.qty}</td><td>{formatRupiah(line.subtotal)}</td></tr>
            ))}
          </tbody></table></div>
          {(!transaction.itemsJson || transaction.itemsJson.length===0) && <p className="muted">{transaction.items || "Tidak ada detail item."}</p>}
        </Card>
      </div>

      <div style={{marginTop:20}}>
        <Card title="Verifikasi Pembayaran Manual (QRIS / Bukti Transfer)">
          <p className="small muted" style={{marginBottom:10}}>Bukti transfer hanya dapat dilihat owner tenant ini. Konfirmasi bersifat idempotent (stok/transaksi tidak diproses dua kali). Jangan konfirmasi tanpa memeriksa bukti.</p>
          <div style={{display:'flex', gap:8, flexWrap:'wrap', marginBottom:10}}>
            <button type="button" className="btn" disabled={busy || !transaction.paymentProofKey} onClick={async ()=>{
              setBusy(true); setMessage('');
              try { const blob = await fetchOwnerPaymentProofBlob(transaction.id); const url = URL.createObjectURL(blob); setProofUrl(url); }
              catch(e){ setMessage(e instanceof Error ? e.message : 'Gagal membuka bukti.'); }
              finally { setBusy(false); }
            }}>Lihat Bukti Transfer</button>
            <button type="button" className="btn btn-primary" disabled={busy || transaction.paymentStatus === 'Lunas'} onClick={async ()=>{
              if(!window.confirm('Konfirmasi pembayaran ini sebagai LUNAS? Stok akan dipotong sesuai resep (sekali saja).')) return;
              setBusy(true); setMessage('');
              try { const r = await ownerVerifyPayment(transaction.id, 'approve'); setMessage(r.message || 'Pembayaran diverifikasi.'); await refresh(); }
              catch(e){ setMessage(e instanceof Error ? e.message : 'Gagal verifikasi.'); }
              finally { setBusy(false); }
            }}>Konfirmasi Lunas</button>
            <button type="button" className="btn" disabled={busy || transaction.paymentStatus === 'Lunas'} onClick={async ()=>{
              const reason = window.prompt('Alasan penolakan (opsional):', 'Bukti transfer tidak jelas / nominal tidak sesuai') || '';
              setBusy(true); setMessage('');
              try { const r = await ownerVerifyPayment(transaction.id, 'reject', reason); setMessage(r.message || 'Bukti ditolak.'); await refresh(); }
              catch(e){ setMessage(e instanceof Error ? e.message : 'Gagal menolak bukti.'); }
              finally { setBusy(false); }
            }}>Tolak Bukti</button>
          </div>
          {proofUrl && <img src={proofUrl} alt="Bukti transfer" style={{maxWidth:360,width:'100%',borderRadius:12,border:'1px solid #e5e7eb'}} />}
          {!transaction.paymentProofKey && <p className="small muted">Belum ada bukti transfer diunggah customer.</p>}
        </Card>
      </div>
    </>
  );
}
