import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { formatRupiah, type Product } from "../../data/sampleData";
import { whatsappUrl } from "../../lib/whatsapp";
import { DripEdge } from "../../components/DripEdge";

const ALL_CATEGORY = "Semua Menu";
const HERO_IMAGES = [
  "/images/products/bananacano.jpg",
  "/images/products/kopi-susu-gula-aren.jpg",
  "/images/products/orangecano.jpg",
];

const shortPrice = (value: number) => `${Math.round(value / 1000)}k`;

function ProductCard({ product }: { product: Product }) {
  const { addToCart, startDirectOrder } = useApp();
  const navigate = useNavigate();
  const [temperature, setTemperature] = useState("Iced");
  const [sugar, setSugar] = useState("Less Sugar (50%)");
  const options = `${temperature} • ${sugar}`;

  return (
    <article className="signature-card">
      <div className="signature-media">
        {product.image ? (
          <img className="product-image" src={product.image} alt={product.name} loading="lazy" />
        ) : (
          <span className="signature-emoji" aria-hidden="true">
            {product.visual}
          </span>
        )}
      </div>
      <div className="signature-body">
        <div className="signature-meta-row">
          <span className="signature-tag">{product.tag || product.category}</span>
          {!product.available && <span className="signature-unavailable">Habis</span>}
        </div>
        <div className="signature-title-row">
          <h3>{product.name}</h3>
          <strong className="signature-price">{formatRupiah(product.price)}</strong>
        </div>
        <p className="signature-desc">{product.description || "Racikan kopi segar Sampaharu Coffee."}</p>
        <div className="signature-card-foot">
          <div className="signature-options">
            <select
              aria-label={`Suhu ${product.name}`}
              value={temperature}
              onChange={(event) => setTemperature(event.target.value)}
            >
              <option>Iced</option>
              <option>Hot</option>
            </select>
            <select
              aria-label={`Tingkat manis ${product.name}`}
              value={sugar}
              onChange={(event) => setSugar(event.target.value)}
            >
              <option>Normal (100%)</option>
              <option>Less Sugar (50%)</option>
              <option>No Sugar (0%)</option>
            </select>
          </div>
          <div className="signature-actions">
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => addToCart(product.id, 1, options)}
            >
              + Keranjang
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                startDirectOrder(product.id, 1, options);
                navigate("/pesanan");
              }}
            >
              Pesan
            </button>
          </div>
          <Link to={`/products/${product.id}`} className="signature-detail">
            Lihat Detail →
          </Link>
        </div>
      </div>
    </article>
  );
}

export function HomePage() {
  const { productList, cartCount, startDirectOrder, whatsappNumber } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const categoryRowRef = useRef<HTMLDivElement>(null);
  const [activeCategory, setActiveCategory] = useState(ALL_CATEGORY);

  useEffect(() => {
    const id = location.hash.replace("#", "");
    if (!id) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.hash]);

  const categories = useMemo(
    () => [ALL_CATEGORY, ...Array.from(new Set(productList.map((item) => item.category)))],
    [productList],
  );

  const visibleProducts = useMemo(
    () =>
      activeCategory === ALL_CATEGORY
        ? productList
        : productList.filter((item) => item.category === activeCategory),
    [activeCategory, productList],
  );

  const signatureItems = useMemo(
    () => productList.filter((item) => item.category === "Signature Coffee"),
    [productList],
  );

  const chatHref = whatsappUrl(
    whatsappNumber,
    "Halo Sampaharu Coffee, saya ingin bertanya tentang menu katalog.",
  );

  const chooseCategory = (category: string) => {
    setActiveCategory(category);
    document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" });
  };

  const quickOrder = (product: Product) => {
    startDirectOrder(product.id, 1, "Iced • Less Sugar (50%)");
    navigate("/pesanan");
  };

  const scrollCategories = (direction: number) => {
    categoryRowRef.current?.scrollBy({ left: direction * 260, behavior: "smooth" });
  };

  return (
    <div className="home-page">
      <section className="hero" id="hero">
        <DripEdge className="hero-drip" />
        <div className="container hero-grid">
          <div className="hero-copy">
            <div className="hero-kicker">• Healthy and tasty •</div>
            <h1 className="hero-headline">
              <span className="headline-line">
                <span>START</span>
                <i style={{ backgroundImage: `url(${HERO_IMAGES[0]})` }} />
                <span>YOUR</span>
              </span>
              <span className="headline-line">
                <span>DAY</span>
                <i style={{ backgroundImage: `url(${HERO_IMAGES[1]})` }} />
                <span>THE</span>
              </span>
              <span className="headline-line">
                <span>SAMPAHARU</span>
              </span>
              <span className="headline-line">
                <span>WAY</span>
                <i style={{ backgroundImage: `url(${HERO_IMAGES[2]})` }} />
              </span>
            </h1>
            <p className="hero-lead">
              Temukan minuman segar favorit Anda, pilih suhu dan tingkat manis, lalu pesan dalam
              beberapa langkah. Status pesanan bisa dipantau sampai siap diambil.
            </p>
            <div className="hero-actions">
              <a href="#categories" className="btn btn-pill btn-primary">
                Menu
              </a>
              <a href="#visit" className="btn btn-pill btn-outline-pill">
                Visit Us Today
              </a>
              <a href={chatHref} target="_blank" rel="noreferrer" className="btn btn-pill btn-ghost-pill">
                Chat WhatsApp
              </a>
            </div>
          </div>
          <div className="hero-visual">
            <div className="hero-beans" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="hero-cup">
              <img src={HERO_IMAGES[1]} alt="Minuman signature Sampaharu Coffee" />
              <span className="hero-cup-sticker">Sampaharu Coffee</span>
            </div>
          </div>
        </div>
        <div className="container">
          <div className="about-card">
            <span className="about-kicker">• About us •</span>
            <p>
              AT SAMPAHARU COFFEE, WE SERVE MORE THAN COFFEE—WE SERVE MOMENTS. FROM FRESH
              BREAKFASTS AND SIGNATURE COLD BREWS TO SWEET DELIGHTS, EVERY CUP IS CRAFTED TO
              DELIGHT. YOUR COZY SANCTUARY, ANY TIME OF THE DAY.
            </p>
          </div>
        </div>
      </section>

      <section className="section" id="categories">
        <div className="container">
          <div className="pen-section-head">
            <div className="pen-title-wrap">
              <span className="pen-title-icon" aria-hidden="true">
                🥐
              </span>
              <h2>EXPLORE OUR CATEGORIES</h2>
            </div>
            <div className="pen-arrows">
              <button
                type="button"
                className="pen-arrow"
                aria-label="Kategori sebelumnya"
                onClick={() => scrollCategories(-1)}
              >
                ←
              </button>
              <button
                type="button"
                className="pen-arrow"
                aria-label="Kategori berikutnya"
                onClick={() => scrollCategories(1)}
              >
                →
              </button>
            </div>
          </div>
          <div className="category-row" ref={categoryRowRef}>
            {categories.map((category) => {
              const items =
                category === ALL_CATEGORY
                  ? productList
                  : productList.filter((item) => item.category === category);
              const cover = items.find((item) => item.image)?.image;
              return (
                <button
                  type="button"
                  key={category}
                  className={`category-tile ${activeCategory === category ? "active" : ""}`}
                  onClick={() => chooseCategory(category)}
                >
                  <span className="category-count">{items.length} menu</span>
                  {cover ? (
                    <img className="category-dish" src={cover} alt="" />
                  ) : (
                    <span className="category-dish category-dish-empty" aria-hidden="true">
                      ✨
                    </span>
                  )}
                  <strong>{category}</strong>
                </button>
              );
            })}
          </div>
          <div className="pen-center-cta">
            <button
              type="button"
              className="btn btn-pill btn-primary"
              onClick={() => chooseCategory(ALL_CATEGORY)}
            >
              See Full Menu
            </button>
          </div>
        </div>
      </section>

      <section className="section" id="menu">
        <div className="container">
          <div className="pen-section-head">
            <div className="pen-title-wrap">
              <span className="pen-title-icon" aria-hidden="true">
                ☕
              </span>
              <div>
                <h2>SAMPAHARU MENU</h2>
                <p className="pen-subtitle">
                  {activeCategory === ALL_CATEGORY
                    ? `Menampilkan ${visibleProducts.length} menu pilihan Sampaharu Coffee`
                    : `Kategori: ${activeCategory} (${visibleProducts.length} menu)`}
                </p>
              </div>
            </div>
            <div className="row menu-head-actions">
              <span className="price-list-badge">PRICE LIST</span>
              <button
                type="button"
                className="btn btn-small"
                onClick={() => setActiveCategory(ALL_CATEGORY)}
              >
                Tampilkan Semua
              </button>
            </div>
          </div>
          <div className="menu-divider" />
          {visibleProducts.length === 0 ? (
            <div className="catalog-empty">
              <span className="catalog-empty-icon" aria-hidden="true">☕</span>
              <strong>
                {productList.length === 0
                  ? "Katalog menu masih kosong"
                  : `Belum ada menu pada kategori "${activeCategory}"`}
              </strong>
              <p className="muted">
                {productList.length === 0
                  ? "Menu produk akan tampil di sini setelah ditambahkan oleh Owner."
                  : "Silakan pilih kategori lain atau tampilkan semua menu yang tersedia."}
              </p>
              {activeCategory !== ALL_CATEGORY && (
                <button
                  type="button"
                  className="btn btn-primary btn-small"
                  onClick={() => setActiveCategory(ALL_CATEGORY)}
                >
                  Lihat Semua Menu
                </button>
              )}
            </div>
          ) : (
            <div className="signature-grid">
              {visibleProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="price-list-panel">
            <div className="price-list-head">
              <div>
                <h2>SAMPAHARU MENU</h2>
                <p>Signature Blends & Coffee Price List</p>
              </div>
              <span className="price-list-badge">PRICE LIST</span>
            </div>
            <div className="menu-divider" />
            {signatureItems.length === 0 ? (
              <p className="muted small" style={{ padding: "12px 0" }}>
                Belum ada menu Signature Coffee yang ditampilkan.
              </p>
            ) : (
              <div className="price-list-items">
                {signatureItems.map((product, index) => (
                  <div key={product.id}>
                    <div className="price-list-row">
                      <div className="price-list-info">
                        <strong>{product.name}</strong>
                        <p>{product.description}</p>
                      </div>
                      <div className="price-list-actions">
                        <span className="price-list-price">{shortPrice(product.price)}</span>
                        <button
                          type="button"
                          className="btn btn-small btn-primary"
                          onClick={() => quickOrder(product)}
                        >
                          + Pesan
                        </button>
                      </div>
                    </div>
                    {index < signatureItems.length - 1 && <div className="price-list-divider" />}
                  </div>
                ))}
              </div>
            )}
            <div className="price-list-foot">
              <span>• 100% Arabica & Robusta Blend • Available Iced or Hot • Extra Shot +4k</span>
              <Link to="/pesanan" className="btn btn-small btn-primary">
                🛒 Buka Keranjang ({cartCount} Item)
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="why-card">
            <h2>WHY CHOOSE SAMPAHARU COFFEE?</h2>
            <div className="why-grid">
              {[
                ["✨", "FRESH INGREDIENTS", "Bahan segar dipilih setiap hari untuk kualitas terbaik."],
                ["🌱", "POCKET BOTTLE CONCEPT", "Minuman praktis yang mudah dibawa ke mana saja."],
                ["🚲", "QUICK DELIVERY", "Pesanan siap dalam 10–15 menit setelah konfirmasi."],
                ["💚", "PREMIUM, AFFORDABLE", "Rasa premium dengan harga yang tetap bersahabat."],
              ].map(([icon, title, desc]) => (
                <div className="why-item" key={title}>
                  <span aria-hidden="true">{icon}</span>
                  <strong>{title}</strong>
                  <p>{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="taste-banner">
            <h2>A TASTE YOU'LL WANT TO SHARE</h2>
            <p>Discover the vibe, the brew, and the smiles that make Sampaharu Coffee special.</p>
          </div>
          <div className="gallery-grid">
            {[
              [HERO_IMAGES[1], "Signature Latte"],
              [HERO_IMAGES[2], "Citrus Coffee"],
              [HERO_IMAGES[0], "Banana Blend"],
              ["/images/products/butterscotch-latte.jpg", "Sweet Latte"],
            ].map(([src, label]) => (
              <div className="gallery-tile" style={{ backgroundImage: `url(${src})` }} key={label}>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="visit">
        <div className="container">
          <div className="visit-head">
            <h2>VISIT SAMPAHARU COFFEE</h2>
            <span aria-hidden="true">🧋</span>
          </div>
          <div className="visit-split">
            <div className="visit-card">
              <div className="visit-info">
                <span>WhatsApp</span>
                <strong>{whatsappNumber}</strong>
              </div>
              <div className="visit-info">
                <span>Jam Buka</span>
                <strong>07.00 - 21.00 WIB</strong>
              </div>
              <div className="visit-info">
                <span>Pemesanan</span>
                <strong>Online & takeaway</strong>
              </div>
              <div className="visit-delivery">🚚 DELIVERY & TAKEAWAY AVAILABLE</div>
              <a href={chatHref} target="_blank" rel="noreferrer" className="btn btn-outline-light">
                GET DIRECTIONS VIA WHATSAPP
              </a>
            </div>
            <div className="visit-map" aria-label="Lokasi Sampaharu Coffee">
              <span className="map-road map-road-v1" />
              <span className="map-road map-road-v2" />
              <span className="map-road map-road-h1" />
              <span className="map-road map-road-h2" />
              <span className="map-pin">📍 Sampaharu Coffee</span>
              <span className="map-street map-street-1">SAMPAHARU</span>
              <span className="map-street map-street-2">ONLINE ORDER</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="quote-card">
            <p>
              FROM SUNRISE SIPS TO LATE-NIGHT CHATS, SAMPAHARU COFFEE IS HERE FOR EVERY TASTE AND
              EVERY MOOD. COME FOR THE COFFEE, STAY FOR THE EXPERIENCE
            </p>
            <div className="hero-actions center-actions">
              <a href="#menu" className="btn btn-pill btn-primary">
                Menu
              </a>
              <a href={chatHref} target="_blank" rel="noreferrer" className="btn btn-pill btn-outline-pill">
                Follow Sampaharu Coffee
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
