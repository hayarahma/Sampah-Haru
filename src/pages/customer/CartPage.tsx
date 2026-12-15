import { Link } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { formatRupiah } from "../../data/sampleData";
import {
  IconArrowLeft,
  IconArrowRight,
  IconBag,
  IconBottle,
  IconMinus,
  IconPlus,
  IconTrash,
} from "../../components/icons";

export function CartPage() {
  const { cart, cartTotal, updateQty, removeLine, getProduct } = useApp();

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
      </div>

      <div className="container checkout-body">
        <div className="cart-title-row">
          <div>
            <span className="eyebrow">PESANAN SAYA</span>
            <h1>KERANJANG PESANAN</h1>
          </div>
          <Link to="/#menu" className="btn btn-small">
            Lanjut Belanja
          </Link>
        </div>

        <div className="cart-layout">
          <div className="cart-items">
            {cart.length === 0 ? (
              <div className="checkout-card empty-cart">
                <span className="empty-icon" aria-hidden="true">
                  <IconBag size={28} />
                </span>
                <strong>Keranjang masih kosong</strong>
                <p>Pilih produk favoritmu dari menu lalu tambahkan ke keranjang.</p>
                <Link to="/#menu" className="btn btn-primary">
                  <span>Lihat Menu</span>
                  <IconArrowRight size={15} />
                </Link>
              </div>
            ) : (
              cart.map((line) => {
                const product = getProduct(line.productId);
                if (!product) return null;
                return (
                  <div className="cart-item-card" key={`${line.productId}-${line.options}`}>
                    <div className="cart-thumb">
                      {product.image ? (
                        <img className="cart-thumb-image bottle-cutout" src={product.image} alt={product.name} />
                      ) : (
                        <IconBottle size={26} />
                      )}
                    </div>
                    <div className="cart-item-info">
                      <strong>{product.name}</strong>
                      <div className="option-chips">
                        {line.options.split(" • ").map((opt) => (
                          <span className="option-chip" key={opt}>
                            {opt}
                          </span>
                        ))}
                      </div>
                      <span className="cart-unit-price">{formatRupiah(product.price)} / botol</span>
                    </div>
                    <div className="cart-item-controls">
                      <div className="qty-stepper">
                        <button
                          type="button"
                          aria-label="Kurangi jumlah"
                          onClick={() => updateQty(line.productId, line.options, line.qty - 1)}
                        >
                          <IconMinus size={14} />
                        </button>
                        <strong className="mono">{line.qty}</strong>
                        <button
                          type="button"
                          aria-label="Tambah jumlah"
                          onClick={() => updateQty(line.productId, line.options, line.qty + 1)}
                        >
                          <IconPlus size={14} />
                        </button>
                      </div>
                      <div className="cart-line-subtotal">
                        <strong>{formatRupiah(product.price * line.qty)}</strong>
                        <button
                          type="button"
                          className="link-danger icon-inline-btn"
                          onClick={() => removeLine(line.productId, line.options)}
                        >
                          <IconTrash size={14} />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <aside className="cart-summary-column">
            <div className="checkout-card summary-editorial-card">
              <div className="summary-title-row">
                <h2>RINGKASAN PESANAN</h2>
                <span className="items-badge">{cart.length} Item</span>
              </div>
              <div className="summary-list">
                <div className="summary-row">
                  <span>Subtotal</span>
                  <strong>{formatRupiah(cartTotal)}</strong>
                </div>
                <div className="summary-row">
                  <span>Promo</span>
                  <strong>Belum ada promo</strong>
                </div>
                <div className="summary-row">
                  <span>Biaya kemasan</span>
                  <strong>Disesuaikan saat pemesanan</strong>
                </div>
                <div className="summary-total">
                  <span>Total Pembayaran</span>
                  <strong>{formatRupiah(cartTotal)}</strong>
                </div>
              </div>
              <Link to="/pesanan" className="btn btn-primary btn-block">
                <span>Lanjut ke Checkout</span>
                <IconArrowRight size={15} />
              </Link>
              <Link to="/#menu" className="btn btn-outline-card btn-block">
                Lanjut Belanja
              </Link>
              <p className="cart-note">
                Keranjang ini tersimpan di browser Anda. Pembayaran dikonfirmasi pada tahap berikutnya.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
