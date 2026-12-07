import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { formatRupiah } from "../../data/sampleData";
import { buildOrderMessage, whatsappUrl } from "../../lib/whatsapp";
import { DripEdge } from "../../components/DripEdge";

const paymentMethods = ["QRIS Manual (Upload Bukti)", "Tunai di Outlet"];
const pickupOptions = ["Ambil di Kafe", "Pesan Antar"];

export function OrderPage() {
  const navigate = useNavigate();
  const {
    cart,
    directItem,
    updateQty,
    removeLine,
    clearDirectOrder,
    getProduct,
    placeOrder,
    payOrder,
    whatsappNumber,
  } = useApp();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pickup, setPickup] = useState(pickupOptions[0]);
  const [payment, setPayment] = useState(paymentMethods[0]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const lines = directItem ? [directItem] : cart;
  const total = lines.reduce(
    (sum, line) => sum + (getProduct(line.productId)?.price ?? 0) * line.qty,
    0,
  );
  const isDirect = Boolean(directItem);

  const chatHref = whatsappUrl(
    whatsappNumber,
    buildOrderMessage({
      id: "[pesanan baru]",
      customer: name || "[nama]",
      phone: phone || "[nomor WhatsApp]",
      items: lines.map((line) => ({
        qty: line.qty,
        name: getProduct(line.productId)?.name ?? line.productId,
        options: line.options,
        subtotal: (getProduct(line.productId)?.price ?? 0) * line.qty,
      })),
      total,
      payment: `${payment} • ${pickup}`,
      note: note.trim(),
    }),
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !phone.trim()) {
      setError("Nama dan nomor WhatsApp wajib diisi.");
      return;
    }
    if (lines.length === 0) {
      setError("Belum ada produk untuk dipesan.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const order = await placeOrder(
        name.trim(),
        phone.trim(),
        `${payment} • ${pickup}`,
        lines,
        isDirect ? "direct" : "cart",
        note.trim(),
        pickup,
      );
      // QRIS manual: jangan auto-lunas. Customer unggah bukti di halaman status, owner verifikasi.
      if (payment.toLowerCase().includes("tunai")) {
        // Tunai: tetap menunggu pembayaran di kasir (tidak auto-lunas)
      }
      navigate(`/status?order=${encodeURIComponent(order.id)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pesanan gagal dibuat.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="checkout-page">
      <div className="checkout-top">
        <DripEdge className="checkout-drip" />
        <div className="container checkout-navbar">
          <Link to="/#menu" className="checkout-back">
            ← Kembali ke Menu
          </Link>
          <div className="checkout-brand">
            <strong>Sampaharu Coffee</strong>
            <span>ONLINE ORDERING & QUICK CHECKOUT</span>
          </div>
          <span className="store-status">● Outlet Buka (Siap Pesan)</span>
        </div>
        <div className="container step-bar">
          <span>1. Pilih Menu ✓</span>
          <span className="step-arrow">→</span>
          <span className="step-active">2. Kustomisasi & Keranjang</span>
          <span className="step-arrow">→</span>
          <span>3. Konfirmasi & Bayar</span>
        </div>
      </div>

      <div className="container checkout-body">
        {lines.length === 0 ? (
          <div className="checkout-card empty-cart">
            <span className="empty-icon" aria-hidden="true">
              🛍
            </span>
            <strong>Belum ada produk untuk dipesan</strong>
            <p>Pilih menu, lalu tekan Keranjang atau Pesan pada produk.</p>
            <Link to="/#menu" className="btn btn-primary">
              Lihat Menu
            </Link>
          </div>
        ) : (
          <form onSubmit={submit}>
            <div className="order-head">
              <div>
                <h1>Konfirmasi & Pembayaran</h1>
                <p>
                  {isDirect
                    ? "Pesanan langsung dari satu produk."
                    : "Periksa produk, isi data, lalu pilih metode pembayaran. Untuk QRIS manual, unggah bukti transfer setelah pesanan dibuat."}
                </p>
              </div>
              {isDirect ? (
                <button type="button" className="btn btn-small" onClick={clearDirectOrder}>
                  Batalkan Pesanan Langsung
                </button>
              ) : (
                <Link to="/cart" className="btn btn-small">
                  Lihat Keranjang
                </Link>
              )}
            </div>

            <div className="order-grid">
              <div className="order-left">
                <section className="checkout-card">
                  <h2>1. Item Pesanan</h2>
                  <div className="order-item-list">
                    {lines.map((line) => {
                      const product = getProduct(line.productId);
                      if (!product) return null;
                      return (
                        <div className="order-item" key={`${line.productId}-${line.options}`}>
                          <div className="order-item-thumb">
                            {product.image ? (
                              <img src={product.image} alt={product.name} />
                            ) : (
                              product.visual
                            )}
                          </div>
                          <div className="order-item-info">
                            <strong>{product.name}</strong>
                            <span>{product.description}</span>
                            <div className="option-chips">
                              {line.options.split(" • ").map((option) => (
                                <span className="option-chip active" key={option}>
                                  ✓ {option}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="order-item-side">
                            <span className="order-item-price">{shortPrice(product.price)}</span>
                            {isDirect ? (
                              <strong>{line.qty}x</strong>
                            ) : (
                              <div className="qty-stepper compact">
                                <button
                                  type="button"
                                  aria-label="Kurangi jumlah"
                                  onClick={() =>
                                    updateQty(line.productId, line.options, line.qty - 1)
                                  }
                                >
                                  −
                                </button>
                                <strong className="mono">{line.qty}</strong>
                                <button
                                  type="button"
                                  aria-label="Tambah jumlah"
                                  onClick={() =>
                                    updateQty(line.productId, line.options, line.qty + 1)
                                  }
                                >
                                  +
                                </button>
                              </div>
                            )}
                            <button
                              type="button"
                              className="link-danger"
                              onClick={() =>
                                isDirect
                                  ? clearDirectOrder()
                                  : removeLine(line.productId, line.options)
                              }
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="option-note">
                    Kustomisasi tersedia: suhu, tingkat manis, dan add-on diatur saat memilih menu.
                  </p>
                </section>

                <section className="checkout-card">
                  <h2>2. Informasi Pemesan & Notifikasi</h2>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="order-name">Nama Lengkap</label>
                      <input
                        id="order-name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Nama pelanggan"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="order-phone">
                        Nomor WhatsApp (Untuk struk digital & notifikasi barista)
                      </label>
                      <input
                        id="order-phone"
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        placeholder="08xxxxxxxxxx"
                      />
                    </div>
                  </div>
                  <div className="field order-note-field">
                    <label htmlFor="order-note">Catatan untuk Barista (opsional)</label>
                    <textarea
                      id="order-note"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder="Contoh: less ice, tanpa sedotan, titip ke resepsionis"
                      rows={2}
                    />
                    <small>Catatan ini ikut tercatat di transaksi Owner.</small>
                  </div>
                  <a href={chatHref} target="_blank" rel="noreferrer" className="btn btn-small">
                    Chat WhatsApp Penjual
                  </a>
                </section>

                <section className="checkout-card">
                  <h2>3. Pengambilan & Pembayaran</h2>
                  <h3 className="option-label">Pilih Metode Pengambilan</h3>
                  <div className="choice-row">
                    {pickupOptions.map((item) => (
                      <label
                        key={`pickup-${item}`}
                        className={`choice-chip ${pickup === item ? "active" : ""}`}
                      >
                        <input
                          type="radio"
                          name="pickup"
                          checked={pickup === item}
                          onChange={() => setPickup(item)}
                        />
                        {item === pickupOptions[0] ? "🏪 " : "🛵 "}
                        {item}
                      </label>
                    ))}
                  </div>
                  <p className="option-note">Estimasi siap: 10 - 15 menit setelah konfirmasi.</p>
                  <h3 className="option-label">Metode Pembayaran</h3>
                  <div className="payment-stack">
                    {paymentMethods.map((item) => (
                      <label
                        key={`payment-${item}`}
                        className={`payment-option ${payment === item ? "active" : ""}`}
                      >
                        <input
                          type="radio"
                          name="payment"
                          checked={payment === item}
                          onChange={() => setPayment(item)}
                        />
                        <span>
                          <strong>{item === paymentMethods[0] ? "QRIS Manual" : "Bayar Tunai di Outlet"}</strong>
                          <small>
                            {item === paymentMethods[0]
                              ? "Simulasi gateway • tidak ada uang sungguhan"
                              : "Bayar saat ambil di kafe"}
                          </small>
                        </span>
                      </label>
                    ))}
                  </div>
                </section>
              </div>

              <aside className="order-right">
                <section className="checkout-card">
                  <div className="summary-title-row">
                    <h2>Ringkasan Pesanan</h2>
                    <span className="items-badge">{lines.length} Item</span>
                  </div>
                  <div className="summary-list">
                    {lines.map((line) => (
                      <div className="summary-row" key={`summary-${line.productId}-${line.options}`}>
                        <span>
                          {line.qty}x {getProduct(line.productId)?.name ?? line.productId}
                        </span>
                        <strong>
                          {formatRupiah((getProduct(line.productId)?.price ?? 0) * line.qty)}
                        </strong>
                      </div>
                    ))}
                    <div className="summary-row">
                      <span>Biaya kemasan</span>
                      <strong>Disesuaikan outlet</strong>
                    </div>
                    <div className="summary-total">
                      <span>Total Bayar</span>
                      <strong>{formatRupiah(total)}</strong>
                    </div>
                  </div>
                </section>

                <section className="submit-card">
                  <button type="submit" className="submit-order" disabled={busy}>
                    <span>{busy ? "Memproses..." : `Buat Pesanan • ${formatRupiah(total)}`}</span>
                  </button>
                  <p>✓ Pesanan otomatis masuk ke Barista Sampaharu & struk ke WhatsApp</p>
                  {error && <div className="note note-danger">{error}</div>}
                </section>

                <div className="order-secure-note">
                  🔒 Pembayaran Aman & Terverifikasi • Sampaharu Coffee Official Store
                </div>
              </aside>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

const shortPrice = (value: number) => `${Math.round(value / 1000)}k`;
