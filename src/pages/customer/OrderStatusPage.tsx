import { Link } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { formatRupiah } from "../../data/sampleData";
import { buildOrderMessage, whatsappUrl } from "../../lib/whatsapp";
import { DripEdge } from "../../components/DripEdge";

function StatusNav() {
  return (
    <div className="status-v2-top">
      <DripEdge className="checkout-drip" />
      <div className="container status-v2-nav">
        <Link to="/#menu" className="status-v2-back">
          ← Kembali ke Menu
        </Link>
        <div className="status-v2-brand">
          <strong>Sampaharu Coffee</strong>
          <span>ORDER TRACKING</span>
        </div>
        <span className="status-v2-store">● Outlet Buka (Siap Pesan)</span>
      </div>
    </div>
  );
}

export function OrderStatusPage() {
  const { orders, getProduct, whatsappNumber, statusNotices, acknowledgeOrderUpdate } = useApp();
  const order = orders[0];
  const noticeEntry = Object.entries(statusNotices)[0];
  const noticeOrder = noticeEntry
    ? orders.find((item) => item.id === noticeEntry[0])
    : undefined;

  if (!order) {
    return (
      <div className="status-v2-page">
        <StatusNav />
        <div className="container status-v2-body">
          <div className="status-v2-empty">
            <span aria-hidden="true">📋</span>
            <strong>Belum ada pesanan</strong>
            <p>Pesanan Anda akan muncul di sini setelah melakukan pemesanan dan pembayaran dummy.</p>
            <Link to="/#menu" className="btn btn-primary">
              Lihat Menu
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const paid = order.paymentStatus === "Lunas";
  const completed = order.status === "Selesai";
  const steps = [
    { label: "Pesanan dibuat", state: "Selesai" },
    { label: `Pembayaran ${order.payment} dikonfirmasi`, state: paid ? "Selesai" : "Menunggu" },
    {
      label: "Disiapkan oleh barista",
      state: !paid ? "Menunggu" : completed ? "Selesai" : "Berlangsung",
    },
    { label: "Siap diambil / dikirim", state: completed ? "Selesai" : "Menunggu" },
    { label: "Pesanan selesai", state: completed ? "Selesai" : "Menunggu" },
  ] as const;

  const message = buildOrderMessage({
    id: order.id,
    customer: order.customer,
    phone: order.phone,
    items: order.items.map((line) => ({
      qty: line.qty,
      name: getProduct(line.productId)?.name ?? line.productId,
      options: line.options,
      subtotal: (getProduct(line.productId)?.price ?? 0) * line.qty,
    })),
    total: order.total,
    payment: order.payment,
    paymentStatus: order.paymentStatus,
    note: order.note,
  });
  const chatHref = order.whatsappLink || whatsappUrl(whatsappNumber, message);
  const badgeTone = !paid ? "wait" : completed ? "done" : "current";

  return (
    <div className="status-v2-page">
      <StatusNav />

      <div className="container status-v2-body">
        <header className="status-v2-head">
          <div>
            <span className="status-v2-eyebrow">ORDER TRACKING</span>
            <h1>Status Pesanan</h1>
            <p>
              Pesanan {order.id} • {order.createdAt}
            </p>
          </div>
          <span className={`status-v2-main-badge badge-${badgeTone}`}>{order.status}</span>
        </header>

        {noticeEntry && (
          <div className="status-v2-notice">
            <span aria-hidden="true">🔔</span>
            <div>
              <strong>Pembaruan dari Sampaharu Coffee</strong>
              <p>
                {noticeOrder ? `Pesanan ${noticeOrder.id}: ` : ""}
                {noticeEntry[1]}
              </p>
              <small>Status pesanan diperbarui otomatis setiap 5 detik.</small>
            </div>
            <button
              type="button"
              onClick={() => acknowledgeOrderUpdate(noticeEntry[0])}
              aria-label="Tandai notifikasi dibaca"
            >
              ×
            </button>
          </div>
        )}

        <div className="status-v2-grid">
          <section className="status-v2-card status-v2-timeline">
            <h2>Progres Pesanan</h2>
            <div className="status-v2-steps">
              {steps.map((step, index) => {
                const tone =
                  step.state === "Selesai"
                    ? "done"
                    : step.state === "Berlangsung"
                      ? "current"
                      : "waiting";
                return (
                  <div className={`status-v2-step step-${tone}`} key={step.label}>
                    <span className="status-v2-dot">{index + 1}</span>
                    <strong>{step.label}</strong>
                    <span className={`status-v2-state state-${tone}`}>{step.state}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="status-v2-side">
            <section className="status-v2-card status-v2-detail">
              <h2>Detail Pesanan</h2>
              <div className="status-v2-rows">
                <div className="status-v2-row">
                  <span>Produk</span>
                  <strong>
                    {order.items
                      .map(
                        (line) =>
                          `${line.qty}x ${getProduct(line.productId)?.name ?? line.productId}`,
                      )
                      .join(", ")}
                  </strong>
                </div>
                <div className="status-v2-row">
                  <span>Metode</span>
                  <strong>{order.payment}</strong>
                </div>
                <div className="status-v2-row">
                  <span>Total</span>
                  <strong>{formatRupiah(order.total)}</strong>
                </div>
                <div className="status-v2-row">
                  <span>Status bayar</span>
                  <strong>{order.paymentStatus ?? (paid ? "Lunas" : "Menunggu")}</strong>
                </div>
                <div className="status-v2-row">
                  <span>Nama</span>
                  <strong>{order.customer}</strong>
                </div>
                {order.note && (
                  <div className="status-v2-row status-v2-note-row">
                    <span>Keterangan</span>
                    <strong>{order.note}</strong>
                  </div>
                )}
                {order.ownerUpdate && (
                  <div className="status-v2-row status-v2-note-row">
                    <span>Pembaruan Owner</span>
                    <strong>{order.ownerUpdate}</strong>
                  </div>
                )}
              </div>
            </section>

            <section className="status-v2-help">
              <h3>Butuh bantuan pesanan?</h3>
              <p>
                {paid
                  ? "Pembayaran dummy sudah dikonfirmasi. Untuk bantuan pesanan, hubungi WhatsApp resmi Sampaharu Coffee."
                  : "Pembayaran belum dikonfirmasi. Selesaikan pembayaran dummy di laman pemesanan atau hubungi penjual."}
              </p>
              <small>WhatsApp resmi: {whatsappNumber}</small>
            </section>

            <a href={chatHref} target="_blank" rel="noreferrer" className="status-v2-btn">
              Kirim Pesanan via WhatsApp
            </a>
            <Link to="/" className="status-v2-btn status-v2-btn-home">
              Kembali ke Beranda
            </Link>
          </aside>
        </div>
      </div>
    </div>
  );
}
