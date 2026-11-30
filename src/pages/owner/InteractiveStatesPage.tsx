import { useState } from "react";
import { Card, PageHeader, SampleNote } from "../../components/ui";

export function InteractiveStatesPage() {
  const [form, setForm] = useState({ name: "", price: "", description: "" });
  const [success, setSuccess] = useState(
    "Berhasil • Purchase Order #PO-088 diterima. Stok bertambah +3.000 ml.",
  );
  const [failure, setFailure] = useState(
    "Simpan produk dibatalkan: harga jual lebih rendah dari total HPP resep.",
  );
  const [confirmText, setConfirmText] = useState(
    "Stok Puree Pisang Cavendish tersisa 620 ml, di bawah Safety Stock 800 ml. Jika dinonaktifkan, Bananacano akan disembunyikan sementara dari Customer Version.",
  );

  const cancelForm = () => {
    setForm({ name: "", price: "", description: "" });
    setFailure("Form dibatalkan. Tidak ada perubahan yang disimpan.");
  };

  const saveForm = () => {
    const price = Number(form.price);
    if (!form.name.trim() || !Number.isFinite(price) || price <= 0) {
      setFailure("Simpan dibatalkan: nama produk dan harga jual wajib valid.");
      return;
    }
    setSuccess(`Berhasil • ${form.name.trim()} disimpan di sesi browser ini.`);
  };

  return (
    <>
      <PageHeader
        eyebrow="Design system states"
        title="State Interaktif"
        description="Form tambah/edit, modal konfirmasi, dan notifikasi."
      />
      <div className="grid-2">
        <Card title="Form Tambah Produk Baru">
          <div className="field">
            <label>Nama Produk</label>
            <input
              placeholder="Nama produk"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            />
          </div>
          <div className="field">
            <label>Harga Jual</label>
            <input
              placeholder="16000"
              value={form.price}
              onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))}
            />
          </div>
          <div className="field">
            <label>Deskripsi</label>
            <textarea
              placeholder="Deskripsi singkat"
              value={form.description}
              onChange={(event) =>
                setForm((current) => ({ ...current, description: event.target.value }))
              }
            />
          </div>
          <div className="row">
            <button type="button" className="btn" onClick={cancelForm}>Batal</button>
            <button type="button" className="btn btn-primary" onClick={saveForm}>
              Simpan & Terbitkan ke Customer
            </button>
          </div>
        </Card>

        <Card title="Modal Konfirmasi">
          <div className="note note-warning">{confirmText}</div>
          <div className="row">
            <button
              type="button"
              className="btn"
              onClick={() => setConfirmText("Konfirmasi dibatalkan.")}
            >
              Kembali
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() =>
                setConfirmText("Menu Bananacano dinonaktifkan di sesi browser ini.")
              }
            >
              Ya, Nonaktifkan Menu
            </button>
          </div>
        </Card>

        <Card title="Notifikasi Berhasil">
          <div className="note">{success}</div>
        </Card>

        <Card title="Notifikasi Gagal">
          <div className="note note-danger">{failure}</div>
        </Card>
      </div>
      <div style={{ marginTop: 18 }}>
        <SampleNote>
          Interaksi pada halaman ini berjalan di browser sebagai prototype dan validasi,
          tanpa backend.
        </SampleNote>
      </div>
    </>
  );
}
