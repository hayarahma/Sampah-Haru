import { Link } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { formatRupiah } from "../../data/sampleData";
import { DripEdge } from "../../components/DripEdge";

export function CartPage() {
  const { cart, cartTotal, updateQty, removeLine, getProduct } = useApp();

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
      </div>

      <div className="container checkout-body">
        <div className="cart-title-row">
          <h1>Keranjang Pesanan</h1>
          <Link to="/#menu" className="btn btn-small">
            Lanjut Belanja
          </Link>
        </div>

        <div className="cart-layout">
          <div className="cart-items">
            {cart.length === 0 ? (
              <div className="checkout-card empty-cart">
                <span className="empty-icon" aria-hidden="true">
                  🛍
                </span>
                <strong>Keranjang masih kosong</strong>
                <p>Pilih produk dari menu lalu tambahkan ke keranjang.</p>
                <Link to="/#menu" className="btn btn-primary">
                  Lihat Menu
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
                        <img className="cart-thumb-image" src={product.image} alt={product.name} />
                      ) : (
                        product.visual
                      )}
                    </div>
                    <div className="cart-item-info">
                      <strong>{product.name}</strong>
                      <p>{line.options}</p>
                      <span>{formatRupiah(product.price)}</span>
                    </div>
                    <div className="cart-item-controls">
                      <div className="qty-stepper">
                        <button
                          type="button"
                          aria-label="Kurangi jumlah"
                          onClick={() => updateQty(line.productId, line.options, line.qty - 1)}
                        >
                          −
                        </button>
                        <strong className="mono">{line.qty}</strong>
                        <button
                          type="button"
                          aria-label="Tambah jumlah"
                          onClick={() => updateQty(line.productId, line.options, line.qty + 1)}
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        className="link-danger"
                        onClick={() => removeLine(line.productId, line.options)}
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <aside className="cart-summary-column">
            <div className="checkout-card">
              <div className="summary-title-row">
                <h2>Ringkasan Pesanan</h2>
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
                Lanjut ke Checkout
              </Link>
              <Link to="/#menu" className="btn btn-outline-card btn-block">
                Lanjut Belanja
              </Link>
              <p className="cart-note">
                Keranjang ini milik browser Anda dan kosong saat pertama dibuka. Belum ada
                pembayaran sampai Anda melanjutkan ke laman pemesanan.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
