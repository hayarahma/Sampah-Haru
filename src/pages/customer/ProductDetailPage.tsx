import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { formatRupiah } from "../../data/sampleData";
import { buildProductMessage, whatsappUrl } from "../../lib/whatsapp";
import {
  IconArrowLeft,
  IconArrowRight,
  IconBottle,
  IconCart,
  IconCheckCircle,
  IconChevronRight,
  IconMinus,
  IconPlus,
  IconStar,
  IconWhatsapp,
} from "../../components/icons";

const TEMPERATURES = ["Iced"];
const SUGAR_LEVELS = ["Normal (100%)", "Less Sugar (50%)", "No Sugar (0%)"];

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart, startDirectOrder, getProduct, productList, whatsappNumber, bootstrapStatus, refresh } = useApp();
  const [qty, setQty] = useState(1);
  const [temperature, setTemperature] = useState("Iced");
  const [sugar, setSugar] = useState("Less Sugar (50%)");
  const [added, setAdded] = useState(false);
  const product = id ? getProduct(id) : undefined;

  if (!product) {
    if (bootstrapStatus === "loading") {
      return (
        <div className="container page">
          <div className="checkout-card empty-cart" role="status" aria-live="polite">
            <span className="empty-icon" aria-hidden="true">
              <IconBottle size={28} />
            </span>
            <strong>Memuat menu</strong>
            <p>Sedang mengambil data produk terbaru dari server.</p>
          </div>
        </div>
      );
    }

    if (bootstrapStatus === "error") {
      return (
        <div className="container page">
          <div className="checkout-card empty-cart" role="alert">
            <span className="empty-icon" aria-hidden="true">
              <IconBottle size={28} />
            </span>
            <strong>Menu belum bisa dimuat</strong>
            <p>Koneksi ke server produk gagal. Periksa internet lalu coba lagi.</p>
            <button type="button" className="btn btn-primary" onClick={() => void refresh()}>
              <span>Coba Lagi</span>
            </button>
            <Link to="/" className="btn btn-outline-pill">
              <IconArrowLeft size={16} />
              <span>Kembali ke Menu</span>
            </Link>
          </div>
        </div>
      );
    }

    return (
      <div className="container page">
        <div className="checkout-card empty-cart">
          <span className="empty-icon" aria-hidden="true">
            <IconBottle size={28} />
          </span>
          <strong>Produk tidak ditemukan</strong>
          <p>Menu yang kamu cari mungkin sudah diperbarui atau tidak tersedia.</p>
          <Link to="/" className="btn btn-primary">
            <IconArrowLeft size={16} />
            <span>Kembali ke Menu</span>
          </Link>
        </div>
      </div>
    );
  }

  const options = `${temperature} • ${sugar}`;
  const related = productList.filter((item) => item.id !== product.id && item.image).slice(0, 3);

  const handleAddToCart = () => {
    addToCart(product.id, qty, options);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1500);
  };

  return (
    <div className="detail-page">
      <div className="container detail-body">
        <nav className="detail-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Beranda</Link>
          <IconChevronRight size={13} />
          <Link to="/#menu">Menu</Link>
          <IconChevronRight size={13} />
          <span>{product.name}</span>
        </nav>

        <div className="detail-grid">
          <div className="product-media">
            <div className="detail-visual">
              <span className="detail-visual-badge">{product.tag}</span>
              {product.image ? (
                <img className="detail-image bottle-cutout" src={product.image} alt={product.name} />
              ) : (
                <span className="detail-emoji" aria-hidden="true">
                  <IconBottle size={88} />
                </span>
              )}
            </div>
            <p className="detail-image-note">
              {product.image ? "Foto produk resmi Sampaharu Coffee • Pocket Bottle 200ml" : "Menu tambahan resmi Sampaharu Coffee"}
            </p>
          </div>

          <div className="detail-copy">
            <div className="detail-info">
              <div className="detail-tag-row">
                <span className="detail-tag">{product.category}</span>

              </div>

              <h1>{product.name}</h1>
              <p className="detail-description">{product.description}</p>
              <div className="detail-price-row">
                <div className="detail-price">{formatRupiah(product.price)}</div>
                <span className={`detail-stock-pill ${product.available ? "in" : "out"}`}>
                  {product.available ? "Tersedia Hari Ini" : "Stok Habis"}
                </span>
              </div>

              <div className="detail-meta-card">
                <div className="info-row">
                  <span>Kategori</span>
                  <strong>{product.category}</strong>
                </div>
                <div className="info-row">
                  <span>Penyajian</span>
                  <strong>{product.available ? "Iced (200ml)" : "Tidak tersedia"}</strong>
                </div>
                <div className="info-row">
                  <span>Estimasi Siap</span>
                  <strong>Diproses setelah pembayaran QRIS dikonfirmasi.</strong>
                </div>
              </div>

              <div className="detail-custom-panel">
                <div className="detail-option-group">
                  <label>Suhu Penyajian</label>
                  <div className="detail-pill-group">
                    {TEMPERATURES.map((item) => (
                      <button
                        key={item}
                        type="button"
                        className={`detail-choice-pill ${temperature === item ? "active" : ""}`}
                        onClick={() => setTemperature(item)}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="detail-option-group">
                  <label>Tingkat Manis</label>
                  <div className="detail-pill-group">
                    {SUGAR_LEVELS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        className={`detail-choice-pill ${sugar === item ? "active" : ""}`}
                        onClick={() => setSugar(item)}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="quantity-row">
                  <strong>Jumlah Botol</strong>
                  <div className="qty-stepper">
                    <button
                      type="button"
                      aria-label="Kurangi jumlah"
                      onClick={() => setQty((value) => Math.max(1, value - 1))}
                    >
                      <IconMinus size={14} />
                    </button>
                    <strong className="mono">{qty}</strong>
                    <button
                      type="button"
                      aria-label="Tambah jumlah"
                      onClick={() => setQty((value) => value + 1)}
                    >
                      <IconPlus size={14} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="detail-actions">
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={handleAddToCart}
                >
                  {added ? <IconCheckCircle size={16} /> : <IconCart size={16} />}
                  <span>{added ? "Masuk Keranjang" : "Tambah ke Keranjang"}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    startDirectOrder(product.id, qty, options);
                    navigate("/pesanan");
                  }}
                >
                  <span>Beli Sekarang</span>
                  <IconArrowRight size={16} />
                </button>
              </div>

              <a
                href={whatsappUrl(whatsappNumber, buildProductMessage(product.name))}
                target="_blank"
                rel="noreferrer"
                className="btn btn-small detail-wa"
              >
                <IconWhatsapp size={15} />
                <span>Tanya Varian via WhatsApp</span>
              </a>

              <p className="detail-note">
                Pesanan Anda tersimpan di browser ini dan dapat dilanjutkan langsung ke checkout.
              </p>
            </div>
          </div>
        </div>

        {related.length > 0 && (
          <section className="detail-related">
            <div className="detail-related-head">
              <div>
                <span className="eyebrow">EKSPLORASI LAINNYA</span>
                <h2>MENU SIGNATURE LAINNYA</h2>
              </div>
              <Link to="/#menu" className="btn btn-small">
                <span>Semua Menu</span>
                <IconArrowRight size={14} />
              </Link>
            </div>
            <div className="detail-related-grid">
              {related.map((item) => (
                <Link key={item.id} to={`/products/${item.id}`} className="detail-related-card">
                  <div className="detail-related-media">
                    {item.image ? (
                      <img className="bottle-cutout" src={item.image} alt={item.name} />
                    ) : (
                      <IconBottle size={32} />
                    )}
                  </div>
                  <div className="detail-related-info">
                    <span className="detail-related-tag">{item.tag}</span>
                    <strong>{item.name}</strong>
                    <span>{formatRupiah(item.price)}</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
