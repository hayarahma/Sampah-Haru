import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { formatRupiah } from "../../data/sampleData";
import { buildOrderMessage, whatsappUrl } from "../../lib/whatsapp";
import {
  IconArrowLeft,
  IconArrowRight,
  IconBag,
  IconBottle,
  IconCheckCircle,
  IconMinus,
  IconPlus,
  IconShield,
  IconTrash,
  IconWhatsapp,
} from "../../components/icons";

const paymentMethods = ["QRIS Manual (Upload Bukti)"];
const pickup = "Pesan Antar";

const shortPrice = (value: number) => `${Math.round(value / 1000)}k`;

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
    whatsappNumber,
  } = useApp();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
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
        <div className="container checkout-navbar">
          <Link to="/#menu" className="checkout-back">
            <IconArrowLeft size={16} />
            <span>Kembali ke Menu</span>
          </Link>
          <div className="checkout-brand">
            <strong>SAMPAHARU COFFEE</strong>
            <span>ONLINE ORDERING & QUICK CHECKOUT</span>
          </div>
          <span className="store-status">
            <span className="status-dot" aria-hidden="true" />
            DELIVERY ONLY
          </span>
        </div>

        <div className="container step-bar">
          <span>1. Pilih Menu</span>
          <span className="step-arrow" aria-hidden="true">
            <IconArrowRight size={14} />
          </span>
          <span className="step-active">2. Kustomisasi & Data</span>
          <span className="step-arrow" aria-hidden="true">
            <IconArrowRight size={14} />
          </span>
          <span>3. Konfirmasi & Bayar</span>
        </div>
      </div>

      <div className="container checkout-body">
        {lines.length === 0 ? (
          <div className="checkout-card empty-cart">
            <span className="empty-icon" aria-hidden="true">
              <IconBag size={28} />
            </span>
            <strong>Belum ada produk untuk dipesan</strong>
            <p>Pilih menu, lalu tekan Tambah ke Keranjang atau Pesan Langsung pada produk.</p>
            <Link to="/#menu" className="btn btn-primary">
              <span>Lihat Menu</span>
              <IconArrowRight size={15} />
            </Link>
          </div>
        ) : (
          <form onSubmit={submit}>
            <div className="order-head">
              <div>
                <span className="eyebrow">CHECKOUT PESANAN</span>
                <h1>KONFIRMASI & PEMBAYARAN</h1>
                <p>
                  {isDirect
                    ? "Pesanan langsung dari satu produk."
                    : "Periksa produk, isi data pemesan, lalu pilih metode pembayaran."}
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
                  <div className="checkout-step-head">
                    <span className="checkout-step-num">01</span>
                    <h2>ITEM PESANAN</h2>
                  </div>
                  <div className="order-item-list">
                    {lines.map((line) => {
                      const product = getProduct(line.productId);
                      if (!product) return null;
                      return (
                        <div className="order-item" key={`${line.productId}-${line.options}`}>
                          <div className="order-item-thumb">
                            {product.image ? (
                              <img className="bottle-cutout" src={product.image} alt={product.name} />
                            ) : (
                              <IconBottle size={22} />
                            )}
                          </div>
                          <div className="order-item-info">
                            <strong>{product.name}</strong>
                            <span>{product.description}</span>
                            <div className="option-chips">
                              {line.options.split(" • ").map((option) => (
                                <span className="option-chip active" key={option}>
                                  {option}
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
                                  <IconMinus size={12} />
                                </button>
                                <strong className="mono">{line.qty}</strong>
                                <button
                                  type="button"
                                  aria-label="Tambah jumlah"
                                  onClick={() =>
                                    updateQty(line.productId, line.options, line.qty + 1)
                                  }
                                >
                                  <IconPlus size={12} />
                                </button>
                              </div>
                            )}
                            <button
                              type="button"
                              className="link-danger icon-inline-btn"
                              onClick={() =>
                                isDirect
                                  ? clearDirectOrder()
                                  : removeLine(line.productId, line.options)
                              }
                            >
                              <IconTrash size={13} />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="option-note">
                    Suhu dan tingkat manis disesuaikan saat memilih menu.
                  </p>
                </section>

                <section className="checkout-card">
                  <div className="checkout-step-head">
                    <span className="checkout-step-num">02</span>
                    <h2>INFORMASI PEMESAN & NOTIFIKASI</h2>
                  </div>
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
                        Nomor WhatsApp (Struk & notifikasi barista)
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
                  <a href={chatHref} target="_blank" rel="noreferrer" className="btn btn-small" style={{ marginTop: 12 }}>
                    <IconWhatsapp size={15} />
                    <span>Chat WhatsApp Penjual</span>
                  </a>
                </section>

                <section className="checkout-card">
                  <div className="checkout-step-head">
                    <span className="checkout-step-num">03</span>
                    <h2>PENGAMBILAN & PEMBAYARAN</h2>
                  </div>
                  <h3 className="option-label">Metode Pengambilan</h3>
                  <div className="choice-row">
                    <div className="choice-chip active">
                      
                      <span>Pesan Antar</span>
                    </div>
                  </div>
                  <p className="option-note">Pesanan diproses setelah pembayaran QRIS dikonfirmasi.</p>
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
                          <strong>{item === paymentMethods[0] ? "QRIS Manual (Upload Bukti)" : "Pembayaran QRIS"}</strong>
                          <small>
                            {item === paymentMethods[0]
                              ? "Scan QRIS lalu unggah bukti transfer di halaman status pesanan"
                              : "Pembayaran hanya melalui QRIS."}
                          </small>
                        </span>
                      </label>
                    ))}
                  </div>
                </section>
              </div>

              <aside className="order-right">
                <section className="checkout-card summary-editorial-card">
                  <div className="summary-title-row">
                    <h2>RINGKASAN PESANAN</h2>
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
                      <span>Pengambilan</span>
                      <strong>{pickup}</strong>
                    </div>
                    <div className="summary-row">
                      <span>Biaya kemasan</span>
                      <strong>Termasuk</strong>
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
                    <IconArrowRight size={16} />
                  </button>
                  <p className="submit-card-note">
                    <IconCheckCircle size={13} />
                    <span>Pesanan langsung masuk ke Barista Sampaharu</span>
                  </p>
                  {error && <div className="note note-danger">{error}</div>}
                </section>

                <div className="order-secure-note">
                  <IconShield size={14} />
                  <span>Pembayaran Aman & Terverifikasi • Sampaharu Coffee Official</span>
                </div>
              </aside>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
