import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  useApp,
  fetchMyOrders,
  getCustomerSession,
  getPaymentSettings,
  uploadPaymentProof,
  apiBase,
  type Order,
} from "../../context/AppContext";
import { formatRupiah } from "../../data/sampleData";
import { buildOrderMessage, whatsappUrl } from "../../lib/whatsapp";
import {
  IconArrowLeft,
  IconArrowRight,
  IconBottle,
  IconCheckCircle,
  IconClock,
  IconReceipt,
  IconUpload,
  IconWhatsapp,
} from "../../components/icons";

function StatusNav() {
  return (
    <div className="status-v2-top">
      <div className="container status-v2-nav">
        <Link to="/#menu" className="checkout-back">
          <IconArrowLeft size={16} />
          <span>Kembali ke Menu</span>
        </Link>
        <div className="checkout-brand">
          <strong>SAMPAHARU COFFEE</strong>
          <span>REAL-TIME ORDER TRACKING</span>
        </div>
        <span className="store-status">
          <span className="status-dot" aria-hidden="true" />
          Pembaruan Otomatis
        </span>
      </div>
    </div>
  );
}

export function OrderStatusPage() {
  const { orders: localOrders, getProduct, whatsappNumber } = useApp();
  const [orders, setOrders] = useState<Order[]>(localOrders);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [params] = useSearchParams();
  const focusId = params.get("order");
  const [paymentSettings, setPaymentSettings] = useState<{
    qrisEnabled: boolean;
    qrisMerchantName: string;
    qrisInstructions: string;
    qrisImageUrl: string;
  }>({
    qrisEnabled: false,
    qrisMerchantName: "",
    qrisInstructions: "",
    qrisImageUrl: "",
  });
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState("");
  const [uploadMsg, setUploadMsg] = useState("");
  const [uploadErr, setUploadErr] = useState("");
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    try {
      const sess = await getCustomerSession();
      if (sess?.customer) {
        setLoggedIn(true);
        const data = await fetchMyOrders();
        setOrders(data.orders);
        return;
      }
    } catch {
      /* not logged in */
    }
    setLoggedIn(false);
    setOrders(localOrders);
  };

  useEffect(() => {
    void load();
  }, [localOrders.length]);

  useEffect(() => {
    getPaymentSettings()
      .then((d) => setPaymentSettings(d.paymentSettings as any))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => {
      void load();
    }, 5000);
    return () => window.clearInterval(t);
  }, [localOrders.length]);

  const order =
    (focusId ? orders.find((o) => o.id === focusId || o.id === `#${focusId}`) : undefined) ||
    orders[0];

  if (!order) {
    return (
      <div className="status-v2-page">
        <StatusNav />
        <div className="container status-v2-body">
          <div className="checkout-card empty-cart">
            <span className="empty-icon" aria-hidden="true">
              <IconReceipt size={28} />
            </span>
            <h1>BELUM ADA PESANAN</h1>
            <p className="muted">
              Pesanan Anda akan muncul di sini.{" "}
              {loggedIn === false ? "Masuk agar riwayat pesanan tersimpan di akun Anda." : ""}
            </p>
            <div className="hero-actions center-actions">
              <Link to="/#menu" className="btn btn-primary">
                <span>Mulai Pesan</span>
                <IconArrowRight size={15} />
              </Link>
              {loggedIn === false && (
                <Link to="/profile" className="btn btn-outline-pill">
                  Masuk / Daftar
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const waMessage = buildOrderMessage({
    id: order.id,
    customer: order.customer,
    phone: order.phone,
    items: order.items.map((l) => ({
      qty: l.qty,
      name: getProduct(l.productId)?.name ?? l.name ?? "Produk",
      options: l.options,
      subtotal: (getProduct(l.productId)?.price ?? l.price ?? 0) * l.qty,
    })),
    total: order.total,
    payment: order.payment,
    paymentStatus: order.paymentStatus,
    note: order.note,
  });
  const waHref = whatsappUrl(whatsappNumber, waMessage);
  const paymentTone = order.paymentStatus === "Lunas" ? "paid" : "pending";
  const steps = [
    "Pesanan Diterima",
    "Menunggu Pembayaran",
    "Disiapkan Barista",
    "Siap Diambil",
    "Selesai",
  ];
  const activeIndex =
    order.status === "Selesai"
      ? 4
      : order.status === "Siap Diambil"
        ? 3
        : order.status === "Disiapkan Barista" || order.status === "Diproses"
          ? 2
          : order.paymentStatus === "Lunas"
            ? 2
            : 1;

  return (
    <div className="status-v2-page">
      <StatusNav />
      <div className="container status-v2-body">
        <div className="status-v2-heading">
          <div>
            <span className="eyebrow">PELACAKAN PESANAN</span>
            <h1>STATUS & RIWAYAT PESANAN</h1>
            <p>Pantau progres racikan pesanan Anda secara langsung. Halaman diperbarui otomatis.</p>
          </div>
          {loggedIn === false && (
            <Link to="/profile" className="btn btn-small">
              Masuk untuk Simpan Riwayat
            </Link>
          )}
        </div>

        <div className="status-v2-grid">
          <div className="status-v2-main">
            <div className="status-v2-card">
              <div className="status-v2-card-head">
                <div>
                  <div className="status-v2-id">
                    ORDER ID: <strong>{order.id}</strong>
                  </div>
                  <div className="status-v2-placed">
                    {order.createdAt} • {order.customer}
                  </div>
                </div>
                <span className={`status-v2-badge ${paymentTone}`}>
                  {order.paymentStatus === "Lunas" ? "Sudah Dibayar" : "Menunggu Pembayaran"}
                </span>
              </div>

              <div className="status-v2-progress">
                {steps.map((label, index) => {
                  const state = index < activeIndex ? "done" : index === activeIndex ? "active" : "todo";
                  return (
                    <div key={label} className={`status-v2-step ${state}`}>
                      <div className="status-v2-step-icon">
                        {state === "done" ? (
                          <IconCheckCircle size={16} />
                        ) : (
                          <span className="step-dot" />
                        )}
                      </div>
                      <span>{label}</span>
                    </div>
                  );
                })}
              </div>

              <div className="status-v2-items">
                {order.items.map((line) => {
                  const product = getProduct(line.productId);
                  const name = product?.name ?? line.name ?? "Produk";
                  const price = product?.price ?? line.price ?? 0;
                  return (
                    <div
                      key={`${order.id}-${line.productId}-${line.options}`}
                      className="status-v2-item"
                    >
                      <div className="status-v2-item-media">
                        {product?.image ? (
                          <img className="bottle-cutout" src={product.image} alt={name} />
                        ) : (
                          <span className="status-v2-item-emoji">
                            <IconBottle size={22} />
                          </span>
                        )}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div className="status-v2-item-name">{name}</div>
                        <div className="status-v2-item-option">{line.options}</div>
                        <div className="status-v2-item-qty">Qty: {line.qty}</div>
                      </div>
                      <strong className="status-v2-item-price">
                        {formatRupiah(price * line.qty)}
                      </strong>
                    </div>
                  );
                })}
              </div>

              <div className="status-v2-total-row">
                <span>Total Pembayaran</span>
                <strong>{formatRupiah(order.total)}</strong>
              </div>

              <div className="status-v2-actions">
                <a
                  className="btn btn-primary status-v2-wa"
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                >
                  <IconWhatsapp size={16} />
                  <span>Hubungi via WhatsApp</span>
                </a>
                <span className="status-v2-auto">
                  <span className="status-dot" aria-hidden="true" />
                  <span>Status diperbarui otomatis</span>
                </span>
              </div>
            </div>

            {order.paymentStatus !== "Lunas" &&
              String(order.payment).toLowerCase().includes("qris") && (
                <div className="status-v2-card qris-upload-card">
                  <div className="qris-card-head">
                    <IconUpload size={18} />
                    <h3>PEMBAYARAN QRIS MANUAL</h3>
                  </div>
                  <p className="muted small">
                    Scan QRIS, bayar sesuai nominal total, lalu unggah bukti transfer. Pembayaran dinyatakan lunas setelah diverifikasi owner.
                  </p>
                  <div className="status-v2-info-row">
                    <span>Total yang harus dibayar</span>
                    <strong>{formatRupiah(order.total)}</strong>
                  </div>
                  <div className="status-v2-info-row">
                    <span>Kode/Nomor Pesanan</span>
                    <strong>{order.id}</strong>
                  </div>
                  {paymentSettings.qrisMerchantName && (
                    <div className="status-v2-info-row">
                      <span>Merchant</span>
                      <strong>{paymentSettings.qrisMerchantName}</strong>
                    </div>
                  )}

                  {paymentSettings.qrisImageUrl ? (
                    <div className="qris-preview-box">
                      <img
                        src={
                          paymentSettings.qrisImageUrl.startsWith("http")
                            ? paymentSettings.qrisImageUrl
                            : `${apiBase.replace(/\/api$/, "")}${paymentSettings.qrisImageUrl}`
                        }
                        alt="QRIS toko"
                      />
                    </div>
                  ) : (
                    <div className="note" style={{ marginTop: 10 }}>
                      QRIS toko belum diunggah owner. Silakan hubungi toko via WhatsApp.
                    </div>
                  )}

                  {paymentSettings.qrisInstructions && (
                    <p className="small muted">{paymentSettings.qrisInstructions}</p>
                  )}

                  <div className="field" style={{ marginTop: 6 }}>
                    <label>Upload bukti transfer (PNG, JPG, WEBP maks 5MB)</label>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setProofFile(f);
                        if (proofPreview) URL.revokeObjectURL(proofPreview);
                        setProofPreview(f ? URL.createObjectURL(f) : "");
                      }}
                    />
                  </div>
                  {proofPreview && (
                    <img
                      src={proofPreview}
                      alt="Preview bukti"
                      className="qris-proof-preview"
                    />
                  )}
                  {uploadMsg && <div className="note note-success">{uploadMsg}</div>}
                  {uploadErr && <div className="note note-danger">{uploadErr}</div>}

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={uploading || !proofFile}
                    onClick={async () => {
                      if (!proofFile) return;
                      setUploading(true);
                      setUploadErr("");
                      setUploadMsg("");
                      try {
                        if (!/^image\/(png|jpeg|jpg|webp)$/i.test(proofFile.type))
                          throw new Error("Format bukti harus PNG/JPG/WEBP.");
                        if (proofFile.size > 5 * 1024 * 1024)
                          throw new Error("Ukuran bukti maksimal 5MB.");
                        const res = await uploadPaymentProof(order.id, proofFile, order.phone);
                        setUploadMsg(
                          res.message ||
                            "Bukti transfer berhasil diunggah. Menunggu verifikasi owner.",
                        );
                        setProofFile(null);
                        if (proofPreview) URL.revokeObjectURL(proofPreview);
                        setProofPreview("");
                        await load();
                      } catch (err) {
                        setUploadErr(
                          err instanceof Error ? err.message : "Gagal mengunggah bukti.",
                        );
                      } finally {
                        setUploading(false);
                      }
                    }}
                  >
                    <IconUpload size={15} />
                    <span>
                      {uploading
                        ? "Mengunggah..."
                        : order.paymentProofStatus === "pending"
                          ? "Kirim Ulang Bukti Transfer"
                          : "Kirim Bukti Transfer"}
                    </span>
                  </button>

                  <div className="small muted">
                    Status bukti:{" "}
                    <strong>
                      {order.paymentProofStatus === "pending"
                        ? "Menunggu verifikasi owner"
                        : order.paymentProofStatus === "rejected"
                          ? "Ditolak - silakan unggah ulang"
                          : order.paymentProofStatus === "approved"
                            ? "Disetujui"
                            : "Belum ada bukti"}
                    </strong>
                    {order.paymentRejectionReason ? (
                      <div>Alasan: {order.paymentRejectionReason}</div>
                    ) : null}
                  </div>
                </div>
              )}

            {orders.length > 1 && (
              <div className="status-v2-card">
                <div className="status-history-head">
                  <h3>RIWAYAT PESANAN SAYA</h3>
                  <span className="items-badge">{orders.length} Pesanan</span>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Waktu</th>
                        <th>Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.slice(0, 8).map((o) => (
                        <tr key={o.id}>
                          <td className="strong">
                            <Link to={`/status?order=${encodeURIComponent(o.id)}`}>{o.id}</Link>
                          </td>
                          <td>{o.createdAt}</td>
                          <td>{formatRupiah(o.total)}</td>
                          <td>{o.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <aside className="status-v2-side">
            <div className="status-v2-card">
              <h3>INFO PESANAN</h3>
              <div className="status-v2-info-row">
                <span>Status</span>
                <strong>{order.status}</strong>
              </div>
              <div className="status-v2-info-row">
                <span>Pembayaran</span>
                <strong>{order.paymentStatus}</strong>
              </div>
              <div className="status-v2-info-row">
                <span>Metode</span>
                <strong>{order.payment}</strong>
              </div>
              <div className="status-v2-info-row">
                <span>Ref</span>
                <strong className="small">{order.paymentReference || "-"}</strong>
              </div>
              {order.ownerUpdate && (
                <div className="status-v2-notice">
                  <IconClock size={18} />
                  <div>
                    <strong>Update dari Barista / Owner</strong>
                    <p>{order.ownerUpdate}</p>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
