import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, PageHeader, SampleNote, StatusBadge } from "../../components/ui";
import { useApp } from "../../context/AppContext";
import { formatRupiah } from "../../data/sampleData";

export function ProductsPage() {
  const { productList, updateProduct, deleteProduct, apiOnline } = useApp();
  const [selectedId, setSelectedId] = useState(productList[0]?.id ?? "");
  const selected = productList.find((item) => item.id === selectedId);
  const [name, setName] = useState(selected?.name ?? "");
  const [tag, setTag] = useState(selected?.tag ?? "");
  const [price, setPrice] = useState(String(selected?.price ?? ""));
  const [message, setMessage] = useState("");

  const chooseProduct = (id: string) => {
    const product = productList.find((item) => item.id === id);
    if (!product) return;
    setSelectedId(id);
    setName(product.name);
    setTag(product.tag);
    setPrice(String(product.price));
    setMessage("");
  };

  const save = () => {
    if (!selectedId || !name.trim()) {
      setMessage("Nama produk wajib diisi.");
      return;
    }
    const value = Number(price);
    if (!Number.isFinite(value) || value <= 0) {
      setMessage("Harga jual harus berupa angka lebih dari 0.");
      return;
    }
    updateProduct(selectedId, {
      name: name.trim(),
      tag: tag.trim(),
      price: value,
    });
    setMessage(
      apiOnline
        ? "Perubahan produk tersimpan di database SQLite dan tampil di katalog."
        : "Perubahan produk tersimpan di sesi browser ini.",
    );
  };

  const remove = () => {
    if (!selectedId) return;
    if (productList.length === 1) {
      setMessage("Produk terakhir tidak dapat dihapus.");
      return;
    }
    const next = productList.find((item) => item.id !== selectedId);
    deleteProduct(selectedId);
    if (next) {
      setSelectedId(next.id);
      setName(next.name);
      setTag(next.tag);
      setPrice(String(next.price));
    }
    setMessage(
      apiOnline
        ? "Produk dihapus dari database SQLite dan katalog."
        : "Produk dihapus dari daftar pada sesi browser ini.",
    );
  };

  return (
    <>
      <PageHeader
        eyebrow="Katalog"
        title="Manajemen Produk"
        description="Kelola nama, deskripsi, harga, status, dan keterhubungan resep."
        action={<Link to="/owner/states" className="btn btn-primary">+ Tambah Produk Baru</Link>}
      />

      <Card title="Daftar Produk">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Produk</th>
                <th>Tag</th>
                <th>Harga</th>
                <th>Kategori</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {productList.map((product) => (
                <tr key={product.id} onClick={() => chooseProduct(product.id)}>
                  <td>{product.name}</td>
                  <td>{product.tag}</td>
                  <td>{formatRupiah(product.price)}</td>
                  <td>{product.category}</td>
                  <td><StatusBadge status={product.available ? "Aktif" : "Nonaktif"} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid-2" style={{ marginTop: 20 }}>
        <Card title="Edit Produk Terpilih">
          <div className="field">
            <label>Nama Produk</label>
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="field">
            <label>Tag Customer Version</label>
            <input value={tag} onChange={(event) => setTag(event.target.value)} />
          </div>
          <div className="field">
            <label>Harga Jual (Rp)</label>
            <input value={price} onChange={(event) => setPrice(event.target.value)} />
          </div>
          <div className="field">
            <label>Resep Terhubung</label>
            <input value={`Resep ${name || "Produk Terpilih"} (4 bahan)`} readOnly />
          </div>
          <div className="row">
            <button type="button" className="btn btn-primary" onClick={save}>
              Simpan & Sinkronkan
            </button>
            <button type="button" className="btn btn-danger" onClick={remove}>
              Hapus
            </button>
          </div>
          <SampleNote>
            {message ??
              (apiOnline
                ? "Pilih produk dari tabel, lalu ubah data. Perubahan tersimpan di database SQLite dan langsung dipakai katalog Customer."
                : "Pilih produk dari tabel, lalu ubah data. API belum berjalan, jadi perubahan hanya tersimpan di sesi browser ini.")}
          </SampleNote>
        </Card>

        <Card title="Informasi Komposisi">
          <div className="small muted">
            Setiap produk dapat memiliki beberapa bahan. Komposisi diatur pada halaman
            Resep & Komposisi Bahan.
          </div>
          <Link to="/owner/recipes" className="btn" style={{ marginTop: 12 }}>
            Kelola Resep
          </Link>
          <div className="note" style={{ marginTop: 16 }}>
            Gambar produk resmi belum tersedia, jadi kartu memakai placeholder visual.
          </div>
        </Card>
      </div>
    </>
  );
}
