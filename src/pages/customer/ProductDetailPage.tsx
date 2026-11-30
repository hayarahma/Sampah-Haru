import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { formatRupiah } from "../../data/sampleData";
import { buildProductMessage, whatsappUrl } from "../../lib/whatsapp";

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart, startDirectOrder, getProduct, whatsappNumber } = useApp();
  const [qty, setQty] = useState(1);
  const [temperature, setTemperature] = useState("Iced");
  const [sugar, setSugar] = useState("Less Sugar (50%)");
  const product = id ? getProduct(id) : undefined;

  if (!product) {
    return (
      <div className="container page">
        <div className="note note-warning">Produk tidak ditemukan.</div>
        <Link to="/" className="btn" style={{ marginTop: 16 }}>
          Kembali ke Menu
        </Link>
      </div>
    );
  }

  const options = `${temperature} • ${sugar}`;

  return (
    <div className="detail-page">
      <div className="detail-body">
        <nav className="detail-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Beranda</Link> / <Link to="/#menu">Menu</Link> / Detail Produk
        </nav>
        <div className="detail-grid">
          <div className="product-media">
            <div className="detail-visual">
              {product.image ? (
                <img className="detail-image" src={product.image} alt={product.name} />
              ) : (
                <span className="detail-emoji" aria-hidden="true">
                  {product.visual}
                </span>
              )}
            </div>
            <p className="detail-image-note">
              {product.image ? "Foto produk resmi Sampaharu Coffee" : "Foto produk resmi belum tersedia"}
            </p>
          </div>

          <div className="detail-info">
            <span className="detail-tag">{product.tag} • Signature Blend</span>
            <h1>{product.name}</h1>
            <p className="detail-description">{product.description}</p>
            <div className="detail-price">{formatRupiah(product.price)}</div>

            <div className="checkout-card detail-meta">
              <div className="info-row">
                <span>Kategori</span>
                <strong>{product.category}</strong>
              </div>
              <div className="info-row">
                <span>Tersedia</span>
                <strong>{product.available ? "Iced / Hot" : "Tidak tersedia"}</strong>
              </div>
              <div className="info-row">
                <span>Estimasi siap</span>
                <strong>10–15 menit</strong>
              </div>
              <div className="info-row">
                <span>Status</span>
                <strong>{product.available ? "Tersedia" : "Habis"}</strong>
              </div>
            </div>

            <div className="checkout-card detail-custom">
              <div className="field">
                <label>Suhu penyajian</label>
                <select value={temperature} onChange={(event) => setTemperature(event.target.value)}>
                  <option>Iced</option>
                  <option>Hot</option>
                </select>
              </div>
              <div className="field">
                <label>Tingkat manis</label>
                <select value={sugar} onChange={(event) => setSugar(event.target.value)}>
                  <option>Normal (100%)</option>
                  <option>Less Sugar (50%)</option>
                  <option>No Sugar (0%)</option>
                </select>
              </div>
              <div className="quantity-row">
                <strong>Jumlah</strong>
                <div className="qty-stepper">
                  <button type="button" onClick={() => setQty((value) => Math.max(1, value - 1))}>
                    −
                  </button>
                  <strong className="mono">{qty}</strong>
                  <button type="button" onClick={() => setQty((value) => value + 1)}>
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="detail-actions">
              <button
                type="button"
                className="btn"
                onClick={() => addToCart(product.id, qty, options)}
              >
                Tambah ke Keranjang
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  startDirectOrder(product.id, qty, options);
                  navigate("/pesanan");
                }}
              >
                Beli Sekarang
              </button>
            </div>
            <a
              href={whatsappUrl(whatsappNumber, buildProductMessage(product.name))}
              target="_blank"
              rel="noreferrer"
              className="btn btn-small detail-wa"
            >
              Tanya via WhatsApp
            </a>
            <p className="detail-note">
              Pesanan Anda tersimpan di browser ini. Data transaksi dan stok hanya ditampilkan di
              halaman Owner.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
