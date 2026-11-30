import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader, SampleNote, StatusBadge } from "../../components/ui";
import { useApp, type TransactionEditPatch } from "../../context/AppContext";
import { formatRupiah, type Transaction } from "../../data/sampleData";

const paymentFilters = ["Semua", "Menunggu", "Lunas", "Gagal"] as const;
const statusFilters = [
  "Semua",
  "Menunggu Pembayaran",
  "Disiapkan Barista",
  "Diproses",
  "Selesai",
  "Batal",
] as const;
const paymentMethods = ["QRIS", "Tunai", "Transfer Bank", "GoPay", "OVO"];
const FRESH_WINDOW_MS = 10 * 60 * 1000;

function EditTransactionModal({
  transaction,
  onClose,
  onSaved,
}: {
  transaction: Transaction;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { updateTransactionDetails } = useApp();
  const [draft, setDraft] = useState<TransactionEditPatch>({
    customer: transaction.customer,
    phone: transaction.phone ?? "",
    payment: transaction.payment,
    paymentStatus: transaction.paymentStatus,
    orderStatus: transaction.orderStatus,
    note: transaction.note ?? "",
  });
  const [saving, setSaving] = useState(false);

  const setField = <K extends keyof TransactionEditPatch>(
    key: K,
    value: TransactionEditPatch[K],
  ) => setDraft((current) => ({ ...current, [key]: value }));

  const save = async () => {
    setSaving(true);
    try {
      await updateTransactionDetails(transaction.id, draft);
      onSaved(
        `${transaction.id} diperbarui. Customer akan melihat notifikasi pada halaman Status Pesanan.`,
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="edit-title">
        <div className="modal-head">
          <div>
            <span className="eyebrow">EDIT TRANSAKSI</span>
            <h3 id="edit-title">{transaction.id}</h3>
            <p className="muted small">Perubahan tersimpan di SQLite dan memicu notifikasi customer.</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Tutup">
            ×
          </button>
        </div>
        <div className="modal-grid">
          <div className="field">
            <label>Nama Pelanggan</label>
            <input
              value={draft.customer}
              onChange={(event) => setField("customer", event.target.value)}
            />
          </div>
          <div className="field">
            <label>Nomor WhatsApp</label>
            <input
              value={draft.phone}
              onChange={(event) => setField("phone", event.target.value)}
            />
          </div>
          <div className="field">
            <label>Pembayaran</label>
            <input
              list="payment-method-options"
              value={draft.payment}
              onChange={(event) => setField("payment", event.target.value)}
            />
            <datalist id="payment-method-options">
              {paymentMethods.map((method) => (
                <option key={method} value={method} />
              ))}
            </datalist>
          </div>
          <div className="field">
            <label>Status Pembayaran</label>
            <select
              value={draft.paymentStatus}
              onChange={(event) =>
                setField("paymentStatus", event.target.value as TransactionEditPatch["paymentStatus"])
              }
            >
              {paymentFilters.slice(1).map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Status Pesanan</label>
            <select
              value={draft.orderStatus}
              onChange={(event) =>
                setField("orderStatus", event.target.value as TransactionEditPatch["orderStatus"])
              }
            >
              {statusFilters.slice(1).map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
          <div className="field modal-field-wide">
            <label>Keterangan</label>
            <textarea
              rows={3}
              value={draft.note}
              onChange={(event) => setField("note", event.target.value)}
              placeholder="Contoh: Pesanan siap diambil pukul 17.00"
            />
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? "Menyimpan..." : "Simpan & Notifikasi Customer"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function TransactionsPage() {
  const { transactionList, refresh } = useApp();
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<(typeof paymentFilters)[number]>("Semua");
  const [statusFilter, setStatusFilter] = useState<(typeof statusFilters)[number]>("Semua");
  const [freshIds, setFreshIds] = useState<string[]>([]);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [message, setMessage] = useState("");
  const seenIds = useRef<string[] | null>(null);

  // Muat ulang data SQLite berkala agar transaksi dari tab customer lain muncul otomatis.
  useEffect(() => {
    const timer = window.setInterval(() => {
      void refresh();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    const ids = transactionList.map((transaction) => transaction.id);
    if (seenIds.current === null) {
      seenIds.current = ids;
      return;
    }
    const added = ids.filter((id) => !seenIds.current?.includes(id));
    if (added.length > 0) {
      setFreshIds((current) => Array.from(new Set([...current, ...added])));
    }
    seenIds.current = ids;
  }, [transactionList]);

  const rows = useMemo(() => {
    return transactionList.filter((transaction) => {
      const haystack = `${transaction.id} ${transaction.customer} ${transaction.phone ?? ""} ${
        transaction.items
      } ${transaction.note ?? ""}`;
      const matchSearch = haystack.toLowerCase().includes(search.toLowerCase());
      const matchPayment =
        paymentFilter === "Semua" || transaction.paymentStatus === paymentFilter;
      const matchStatus = statusFilter === "Semua" || transaction.orderStatus === statusFilter;
      return matchSearch && matchPayment && matchStatus;
    });
  }, [paymentFilter, search, statusFilter, transactionList]);

  const isFresh = (createdAtMs?: number) =>
    Boolean(createdAtMs && Date.now() - createdAtMs < FRESH_WINDOW_MS);

  return (
    <>
      <PageHeader
        eyebrow="Penjualan"
        title="Riwayat Transaksi"
        description="Transaksi customer masuk otomatis ke SQLite. Owner dapat mengubah data dan customer memantau notifikasinya."
      />

      {freshIds.length > 0 && (
        <div className="note note-success transaction-alert">
          <span>
            🔔 <strong>{freshIds.length} transaksi baru</strong> masuk dari laman customer.
            Status, pesanan, pembayaran, dan keterangan sudah ditampilkan di tabel.
          </span>
          <button type="button" onClick={() => setFreshIds([])}>
            Tandai dibaca
          </button>
        </div>
      )}

      {message && (
        <div className="note note-success transaction-alert">
          <span>✅ {message}</span>
          <button type="button" onClick={() => setMessage("")}>
            Tutup
          </button>
        </div>
      )}

      <div className="card">
        <div className="transaction-toolbar">
          <input
            placeholder="Cari ID, nama, WhatsApp, pesanan, atau keterangan..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="transaction-search"
          />
          <div className="transaction-filter-group">
            <label htmlFor="payment-filter">Pembayaran</label>
            <select
              id="payment-filter"
              value={paymentFilter}
              onChange={(event) =>
                setPaymentFilter(event.target.value as (typeof paymentFilters)[number])
              }
            >
              {paymentFilters.map((filter) => (
                <option key={filter} value={filter}>
                  {filter}
                </option>
              ))}
            </select>
          </div>
          <div className="transaction-filter-group">
            <label htmlFor="status-filter">Status</label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as (typeof statusFilters)[number])
              }
            >
              {statusFilters.map((filter) => (
                <option key={filter} value={filter}>
                  {filter}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-wrap" style={{ marginTop: 18 }}>
          <table className="transactions-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Waktu</th>
                <th>Pelanggan</th>
                <th>Pesanan</th>
                <th>Pembayaran</th>
                <th>Status Bayar</th>
                <th>Status Pesanan</th>
                <th>Total</th>
                <th>Keterangan</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((transaction) => {
                const fresh = freshIds.includes(transaction.id) || isFresh(transaction.createdAtMs);
                return (
                  <tr
                    key={transaction.id}
                    className={fresh ? "transaction-row-new" : undefined}
                  >
                    <td>
                      <div className="transaction-id-cell">
                        <strong>{transaction.id}</strong>
                        {fresh && <span className="badge badge-ok tiny">BARU</span>}
                      </div>
                    </td>
                    <td>{transaction.date}</td>
                    <td>
                      {transaction.customer}
                      <br />
                      <span className="muted tiny">{transaction.channel}</span>
                    </td>
                    <td className="transaction-detail-cell">
                      <strong>{transaction.items}</strong>
                      <div className="order-items-mini">
                        {(transaction.itemsJson ?? []).length > 0 ? (
                          transaction.itemsJson?.map((line) => (
                            <span key={`${line.productId}-${line.options}`}>
                              {line.qty}x {line.name} • {line.options}
                            </span>
                          ))
                        ) : (
                          <span className="muted tiny">Detail opsi tidak tersedia</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="payment-method">{transaction.payment}</span>
                      {transaction.paymentReference && (
                        <small className="muted tiny">{transaction.paymentReference}</small>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={transaction.paymentStatus} />
                    </td>
                    <td>
                      <StatusBadge status={transaction.orderStatus} />
                    </td>
                    <td>{formatRupiah(transaction.total)}</td>
                    <td className="transaction-detail-cell keterangan-cell">
                      <span>{transaction.note || "Tidak ada catatan khusus."}</span>
                      {transaction.phone && (
                        <small className="muted tiny">WA: {transaction.phone}</small>
                      )}
                    </td>
                    <td>
                      <div className="transaction-actions">
                        <button
                          type="button"
                          className="btn btn-small btn-primary"
                          onClick={() => setEditing(transaction)}
                        >
                          Edit
                        </button>
                        <Link
                          className="small strong"
                          to={`/owner/transaction/${transaction.id.replace("#", "")}`}
                        >
                          Lihat →
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && (
            <p className="small muted" style={{ padding: 16 }}>
              Tidak ada transaksi yang cocok dengan filter.
            </p>
          )}
        </div>
        <SampleNote>
          Transaksi baru dari customer tersimpan di SQLite. Halaman ini memuat ulang data setiap
          5 detik dan menandai transaksi baru selama 10 menit.
        </SampleNote>
      </div>

      {editing && (
        <EditTransactionModal
          transaction={editing}
          onClose={() => setEditing(null)}
          onSaved={setMessage}
        />
      )}
    </>
  );
}
