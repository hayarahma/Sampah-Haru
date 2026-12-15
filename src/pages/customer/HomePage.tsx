import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { formatRupiah, type Product } from "../../data/sampleData";
import { whatsappUrl } from "../../lib/whatsapp";
import {
  IconArrowRight,
  IconBottle,
  IconCart,
  IconCheckCircle,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconCoffee,
  IconLeaf,
  IconPin,
  IconQuote,
  IconShield,
  IconSparkle,
  IconStar,
  IconWhatsapp,
} from "../../components/icons";

const ALL_CATEGORY = "Semua Menu";

const FALLBACK_HERO_THUMBS = [
  { id: "kopi-susu-gula-aren", name: "Kopi Susu Gula Aren", image: "/images/products/kopi-susu-gula-aren.jpg" },
  { id: "bananacano", name: "Bananacano", image: "/images/products/bananacano.jpg" },
  { id: "orangecano", name: "Orangecano", image: "/images/products/orangecano.jpg" },
  { id: "butterscotch", name: "Butterscotch Latte", image: "/images/products/butterscotch-latte.jpg" },
];

const TICKER_ITEMS = [
  "KOPI SUSU GULA AREN",
  "BANANACANO",
  "ORANGECANO",
  "BUTTERSCOTCH LATTE",
  "100% FRESH DAILY",
  "POCKET BOTTLE 200ML",
  "SAMPAHARU COFFEE",
];

const shortPrice = (value: number) => `${Math.round(value / 1000)}k`;

function ProductCard({ product }: { product: Product }) {
  const { addToCart, startDirectOrder } = useApp();
  const navigate = useNavigate();
  const [temperature, setTemperature] = useState("Iced");
  const [sugar, setSugar] = useState("Less Sugar (50%)");
  const [justAdded, setJustAdded] = useState(false);
  const options = `${temperature} • ${sugar}`;

  const handleAdd = () => {
    addToCart(product.id, 1, options);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1400);
  };

  return (
    <article className="editorial-product-card">
      <Link to={`/products/${product.id}`} className="editorial-product-media" aria-label={`Detail ${product.name}`}>
        <span className="editorial-product-tag">{product.tag}</span>
        {product.image ? (
          <img className="bottle-cutout" src={product.image} alt={product.name} />
        ) : (
          <span className="editorial-product-fallback" aria-hidden="true">
            <IconCoffee size={44} />
          </span>
        )}
      </Link>

      <div className="editorial-product-body">
        <div className="editorial-product-head">
          <h3>
            <Link to={`/products/${product.id}`}>{product.name}</Link>
          </h3>
          <span className="editorial-product-price">{shortPrice(product.price)}</span>
        </div>
        <p className="editorial-product-desc">{product.description}</p>

        <div className="editorial-product-options">
          <select
            aria-label={`Suhu ${product.name}`}
            value={temperature}
            onChange={(event) => setTemperature(event.target.value)}
          >
            <option>Iced</option>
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

        <button
          type="button"
          className={`btn-editorial-cart ${justAdded ? "added" : ""}`}
          onClick={handleAdd}
        >
          {justAdded ? (
            <>
              <IconCheckCircle size={15} />
              <span>DITAMBAHKAN</span>
            </>
          ) : (
            <>
              <IconCart size={15} />
              <span>TAMBAH KE KERANJANG</span>
            </>
          )}
        </button>

        <div className="editorial-product-foot">
          <button
            type="button"
            className="editorial-quick-buy"
            onClick={() => {
              startDirectOrder(product.id, 1, options);
              navigate("/pesanan");
            }}
          >
            Pesan Langsung
          </button>
          <Link to={`/products/${product.id}`} className="editorial-detail-link">
            <span>Detail</span>
            <IconArrowRight size={13} />
          </Link>
        </div>
      </div>
    </article>
  );
}

function AddonCard({ product }: { product: Product }) {
  const { addToCart, startDirectOrder } = useApp();
  const navigate = useNavigate();
  const [justAdded, setJustAdded] = useState(false);

  const handleAdd = () => {
    addToCart(product.id, 1, "Standar");
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1400);
  };

  return (
    <article className="editorial-addon-card">
      <Link to={`/products/${product.id}`} className="editorial-addon-media" aria-label={`Detail ${product.name}`}>
        <span className="editorial-addon-badge">{product.tag}</span>
        <span className="editorial-addon-icon" aria-hidden="true">
          <IconCoffee size={32} />
        </span>
      </Link>

      <div className="editorial-addon-body">
        <div className="editorial-product-head">
          <h3>
            <Link to={`/products/${product.id}`}>{product.name}</Link>
          </h3>
          <span className="editorial-product-price">{shortPrice(product.price)}</span>
        </div>
        <p className="editorial-addon-desc">{product.description}</p>

        <div className="editorial-addon-actions">
          <button
            type="button"
            className={`btn-editorial-cart ${justAdded ? "added" : ""}`}
            onClick={handleAdd}
          >
            {justAdded ? (
              <>
                <IconCheckCircle size={15} />
                <span>DITAMBAHKAN</span>
              </>
            ) : (
              <>
                <IconCart size={15} />
                <span>TAMBAH KE KERANJANG</span>
              </>
            )}
          </button>

          <div className="editorial-addon-links">
            <button
              type="button"
              className="editorial-quick-buy"
              onClick={() => {
                startDirectOrder(product.id, 1, "Standar");
                navigate("/pesanan");
              }}
            >
              Pesan Langsung
            </button>
            <Link to={`/products/${product.id}`} className="editorial-detail-link">
              <span>Detail</span>
              <IconArrowRight size={13} />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

export function HomePage() {
  const { productList, cartCount, addToCart, startDirectOrder, whatsappNumber, getPageContent, bootstrapStatus, refresh } = useApp();
  const homeContent = getPageContent("/");
  const location = useLocation();
  const navigate = useNavigate();
  const categoryRowRef = useRef<HTMLDivElement>(null);
  const [activeCategory, setActiveCategory] = useState(ALL_CATEGORY);
  const [heroIndex, setHeroIndex] = useState(0);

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

  const mainProducts = useMemo(
    () => visibleProducts.filter((item) => item.category !== "Add-on"),
    [visibleProducts],
  );

  const addonProducts = useMemo(
    () => visibleProducts.filter((item) => item.category === "Add-on"),
    [visibleProducts],
  );

  const signatureItems = useMemo(
    () => productList.filter((item) => item.category === "Signature Coffee"),
    [productList],
  );

  const heroProducts = useMemo(() => {
    const withImage = productList.filter((item) => Boolean(item.image));
    if (withImage.length > 0) return withImage.slice(0, 4);
    return FALLBACK_HERO_THUMBS.map((item) => ({
      ...item,
      tag: "SIGNATURE",
      description: "Kopi rumahan dalam pocket bottle.",
      price: 16000,
      category: "Signature Coffee",
      available: true,
      visual: "",
    }));
  }, [productList]);

  const activeHeroProduct = heroProducts[heroIndex] ?? heroProducts[0];
  const spotlightProduct =
    productList.find((item) => item.id === "butterscotch") ?? signatureItems[0] ?? heroProducts[0];
  const collageFirst =
    productList.find((item) => item.id === "kopi-susu-gula-aren") ?? signatureItems[1] ?? activeHeroProduct;
  const collageSecond = productList.find((item) => item.id === "butterscotch") ?? null;
  const storyProduct = signatureItems[3] ?? heroProducts[3] ?? activeHeroProduct;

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

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };


  return (
    <div className="home-page">
      {/* 1. HERO EDITORIAL FOLD */}
      <section className="hero-editorial" id="hero">
        <div className="container">
          <div className="hero-headline-wrap">
            <span className="hero-kicker">BREWED FRESH • MADE FOR YOU</span>
            {/* Judul dapat diedit dari Owner Dashboard */}
            <h1 className="hero-giant-title">{homeContent?.title && homeContent.title !== "Sampaharu Coffee" ? homeContent.title : "FRESH POCKET COFFEE"}</h1>
          </div>

          <div className="hero-stage-grid">
            <div className="hero-left-col">
              <h2 className="hero-sublead">
                Brewed for Your Little Moments.
              </h2>
              <p className="hero-copy">
                Whether it’s a busy morning, a slow afternoon, or a little break in between, every moment deserves something worth enjoying. We’re bringing something new to your everyday moments.
              </p>
              <div className="hero-actions">
                <button
                  type="button"
                  className="btn btn-primary hero-cta-btn"
                  onClick={() => scrollToSection("menu")}
                >
                  <span>LIHAT MENU</span>
                  <IconArrowRight size={16} />
                </button>
                <button
                  type="button"
                  className="btn btn-outline-pill hero-cta-btn"
                  onClick={() => navigate("/pesanan")}
                >
                  PESAN SEKARANG
                </button>
              </div>
              <div className="hero-points">
                <span>
                  <IconLeaf size={14} /> 100% Fresh
                </span>
                <span>
                  <IconBottle size={14} /> 200ml Bottle
                </span>
                <span>
                  <IconBottle size={14} /> 1000 ML
                </span>
              </div>
            </div>

            <div className="hero-center-col" aria-label="Produk unggulan Sampaharu">
              <div className="hero-pedestal">
                <div className="hero-seal">
                  <span>MADE DAILY</span>
                  <strong>200 ML</strong>
                </div>
                <img
                  className="hero-focal-bottle bottle-cutout"
                  src={activeHeroProduct?.image || "/images/products/kopi-susu-gula-aren.jpg"}
                  alt={activeHeroProduct?.name ?? "Sampaharu Coffee"}
                />
                <div className="hero-bottle-caption">
                  <strong>{activeHeroProduct?.name ?? "Kopi Susu Gula Aren"}</strong>
                  <span>{formatRupiah(activeHeroProduct?.price ?? 16000)}</span>
                </div>
              </div>
            </div>

            <div className="hero-right-col">
              <div className="hero-thumb-label">PILIH VARIAN BOTOL</div>
              <div className="hero-thumb-strip" role="tablist" aria-label="Pilih foto varian hero">
                {heroProducts.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={heroIndex === idx}
                    aria-label={item.name}
                    className={`hero-thumb-btn ${heroIndex === idx ? "active" : ""}`}
                    onClick={() => setHeroIndex(idx)}
                  >
                    <img
                      className="bottle-cutout"
                      src={item.image || "/images/products/kopi-susu-gula-aren.jpg"}
                      alt={item.name}
                    />
                  </button>
                ))}
              </div>

            </div>
          </div>
        </div>
      </section>

      {/* 2. DARK FOREST GREEN PREMIUM SHOWCASE */}
      <section className="showcase-dark" id="menu">
        <div className="container">
          <div className="showcase-header">
            <div>
              <span className="showcase-eyebrow">OUR PREMIUM COLLECTION</span>
              <h2>OUR SIGNATURE MENU</h2>
            </div>
            <div className="showcase-controls">
              <div className="showcase-filter-pills" role="tablist" aria-label="Filter kategori menu">
                {categories.map((category) => (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={activeCategory === category}
                    className={`showcase-filter-btn ${activeCategory === category ? "active" : ""}`}
                    onClick={() => setActiveCategory(category)}
                  >
                    {category}
                  </button>
                ))}
              </div>
              <Link to="/pesanan" className="showcase-all-btn">
                <span>KERANJANG ({cartCount})</span>
                <IconArrowRight size={15} />
              </Link>
            </div>
          </div>

          {productList.length === 0 && bootstrapStatus === "loading" && (
            <p className="showcase-status" role="status" aria-live="polite">
              Memuat menu…
            </p>
          )}

          {productList.length === 0 && bootstrapStatus === "error" && (
            <div className="showcase-status" role="alert">
              <p>Menu belum bisa dimuat. Periksa koneksi internet lalu coba lagi.</p>
              <button type="button" className="btn btn-outline-pill" onClick={() => void refresh()}>
                Coba Lagi
              </button>
            </div>
          )}

          {mainProducts.length > 0 && (
            <div className="editorial-product-grid">
              {mainProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {addonProducts.length > 0 && (
            <div className="editorial-addon-section">
              <div className="editorial-addon-head">
                <span className="showcase-eyebrow">PELENGKAP RACIKAN</span>
                <span className="editorial-addon-count">{addonProducts.length} Add-on Tersedia</span>
              </div>
              <div className="editorial-addon-grid">
                {addonProducts.map((product) => (
                  <AddonCard key={product.id} product={product} />
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3. ASYMMETRIC SPOTLIGHT SPLIT */}
      {spotlightProduct && (
        <section className="section spotlight-section">
          <div className="container spotlight-grid">
            <div className="spotlight-copy">
              <span className="eyebrow">BEST SELLER • {spotlightProduct.tag}</span>
              <h2>{spotlightProduct.name}</h2>
              <p className="spotlight-desc">
                {spotlightProduct.description} Dikemas rapat dalam pocket bottle 200ml yang mudah dibawa ke kantor, kampus, maupun perjalanan.
              </p>
              <div className="spotlight-price-row">
                <strong className="spotlight-price">{formatRupiah(spotlightProduct.price)}</strong>
                <span className="spotlight-unit">/ botol 200ml</span>
              </div>
              <div className="hero-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => addToCart(spotlightProduct.id, 1, "Iced • Less Sugar (50%)")}
                >
                  <IconCart size={16} />
                  <span>Tambah ke Keranjang</span>
                </button>
                <Link to={`/products/${spotlightProduct.id}`} className="btn btn-outline-pill">
                  <span>Lihat Detail</span>
                  <IconArrowRight size={15} />
                </Link>
              </div>
            </div>

            <div className="spotlight-collage">
              <Link to={`/products/${collageFirst.id}`} className="collage-frame collage-frame-tall">
                <span className="collage-badge">{collageFirst.tag}</span>
                <img
                  className="bottle-cutout"
                  src={collageFirst.image || "/images/products/bananacano.jpg"}
                  alt={collageFirst.name}
                />
                <div className="collage-caption">
                  <strong>{collageFirst.name}</strong>
                  <span>{shortPrice(collageFirst.price)}</span>
                </div>
              </Link>
              {collageSecond && (
                <Link to={`/products/${collageSecond.id}`} className="collage-frame collage-frame-offset">
                  <span className="collage-badge">{collageSecond.tag}</span>
                  <img
                    className="bottle-cutout"
                    src={collageSecond.image || "/images/products/butterscotch.jpg"}
                    alt={collageSecond.name}
                  />
                  <div className="collage-caption">
                    <strong>{collageSecond.name}</strong>
                    <span>{shortPrice(collageSecond.price)}</span>
                  </div>
                </Link>
              )}

            </div>
          </div>
        </section>
      )}

      {/* 4. BOLD FOREST GREEN MARQUEE STRIP */}
      <div className="ticker-strip" aria-label="Sorotan menu Sampaharu">
        <div className="ticker-track">
          {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, idx) => (
            <span className="ticker-item" key={`${item}-${idx}`}>
              <span>{item}</span>
              <IconSparkle size={16} />
            </span>
          ))}
        </div>
      </div>

      {/* ABOUT SAMPAHARU */}
      <section className="about-section" id="about">
        <div className="container about-container">

          <h2 className="about-title">About Sampaharu Coffee</h2>
          <p className="about-copy">
            Sampaharu Coffee takes its name from a field in Desa Perbesi, Karo, North Sumatra. The name carries a simple story of where our inspiration began. Through Sampaharu Coffee, we bring that inspiration into every cup, creating a fresh and enjoyable coffee experience for your everyday moments.
          </p>
        </div>
      </section>

      {/* 8. DELIVERY & ORDER SECTION */}
      <section className="section visit-section" id="visit">
        <div className="container">
          <div className="visit-head">
            <div>
              <span className="eyebrow">PESANAN ONLINE</span>
              <h2>SAMPAHARU COFFEE</h2>
            </div>
            <span className="visit-badge">DELIVERY ONLY</span>
          </div>

          <div className="visit-split">
            <div className="visit-card">
              <div className="visit-info">
                <span>Pemesanan via WhatsApp</span>
                <strong>{whatsappNumber}</strong>
              </div>
              <div className="visit-info">
                <span>Lokasi Operasional</span>
                <strong>Banyumanik, Semarang</strong>
              </div>
              <div className="visit-info">
                <span>Layanan</span>
                <strong>Online Order & Delivery</strong>
              </div>
              <a href={chatHref} target="_blank" rel="noreferrer" className="btn btn-outline-light">
                <IconWhatsapp size={16} />
                <span>HUBUNGI VIA WHATSAPP</span>
              </a>
            </div>

            <div className="visit-map" aria-label="Area operasional Sampaharu Coffee">
              <span className="map-road map-road-v1" />
              <span className="map-road map-road-v2" />
              <span className="map-road map-road-h1" />
              <span className="map-road map-road-h2" />
              <span className="map-pin">
                <IconPin size={14} />
                <span>Banyumanik, Semarang</span>
              </span>
              <span className="map-street map-street-1">OPERATIONAL AREA</span>
              <span className="map-street map-street-2">SAMPAHARU COFFEE</span>
            </div>
          </div>

          <div className="quote-card">
            <span className="eyebrow">SAMPAHARU COFFEE</span>
            <p>
              Brewed for Your Little Moments.
            </p>
            <div className="hero-actions center-actions">
              <a href="#menu" className="btn btn-pill btn-primary" onClick={(e) => { e.preventDefault(); scrollToSection("menu"); }}>
                Jelajahi Menu
              </a>
              <Link to="/pesanan" className="btn btn-pill btn-outline-pill">
                Mulai Pemesanan
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
