import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, PageHeader, SampleNote } from "../../components/ui";
import { useApp } from "../../context/AppContext";
import { formatRupiah } from "../../data/sampleData";

type OptionGroup = { title: string; items: string[] };

const initialGroups: OptionGroup[] = [
  { title: "Suhu Penyajian", items: ["Dingin (Es)", "Hot (Hangat)"] },
  {
    title: "Tingkat Kemanisan",
    items: ["Normal (100%)", "Less Sugar (50%)", "No Sugar (0%)"],
  },
  { title: "Add-on Berbayar", items: ["Extra Espresso Shot", "Ganti Susu Oat"] },
];

export function MenuCustomizationPage() {
  const { productList, updateProduct, apiOnline } = useApp();
  const [tab, setTab] = useState<"menu" | "options">("menu");
  const [editingId, setEditingId] = useState("");
  const [draftName, setDraftName] = useState("");
  const [draftPrice, setDraftPrice] = useState("");
  const [groups, setGroups] = useState<OptionGroup[]>(() =>
    initialGroups.map((group) => ({ ...group, items: [...group.items] })),
  );

  const startEdit = (id: string, name: string, price: number) => {
    if (editingId === id) {
      const value = Number(draftPrice);
      if (draftName.trim() && Number.isFinite(value) && value > 0) {
        updateProduct(id, { name: draftName.trim(), price: value });
      }
      setEditingId("");
      return;
    }
    setEditingId(id);
    setDraftName(name);
    setDraftPrice(String(price));
  };

  const addOption = (index: number) => {
    setGroups((current) =>
      current.map((group, position) =>
        position === index
          ? { ...group, items: [...group.items, "Pilihan Baru"] }
          : group,
      ),
    );
  };

  return (
    <>
      <PageHeader
        eyebrow="Katalog & opsi"
        title="Manajemen Menu & Opsi Kustomisasi"
        description="Atur menu minuman, grup opsi, tambahan berbayar, dan status tampil."
        action={<Link to="/owner/products" className="btn">Kelola Produk</Link>}
      />

      <div className="tabs">
        <button
          type="button"
          className={`tab ${tab === "menu" ? "active" : ""}`}
          onClick={() => setTab("menu")}
        >
          Daftar Menu Minuman
        </button>
        <button
          type="button"
          className={`tab ${tab === "options" ? "active" : ""}`}
          onClick={() => setTab("options")}
        >
          Opsi Kustomisasi & Add-ons
        </button>
      </div>

      {tab === "menu" ? (
        <Card title="Daftar Menu Minuman">
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Menu</th><th>Harga</th><th>Status</th><th>Aksi</th></tr>
              </thead>
              <tbody>
                {productList.map((product) => {
                  const editing = editingId === product.id;
                  return (
                    <tr key={product.id}>
                      <td>
                        {editing ? (
                          <input
                            value={draftName}
                            onChange={(event) => setDraftName(event.target.value)}
                            style={{ minHeight: 30, padding: "4px 8px" }}
                          />
                        ) : (
                          product.name
                        )}
                      </td>
                      <td>
                        {editing ? (
                          <input
                            value={draftPrice}
                            onChange={(event) => setDraftPrice(event.target.value)}
                            style={{ minHeight: 30, padding: "4px 8px", width: 100 }}
                          />
                        ) : (
                          formatRupiah(product.price)
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className={product.available ? "badge badge-ok" : "badge badge-danger"}
                          onClick={() =>
                            updateProduct(product.id, { available: !product.available })
                          }
                        >
                          {product.available ? "Aktif" : "Nonaktif"}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-small"
                          onClick={() => startEdit(product.id, product.name, product.price)}
                        >
                          {editing ? "Simpan" : "Edit"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Link to="/owner/states" className="btn btn-primary" style={{ marginTop: 14 }}>
            + Tambah Menu Baru
          </Link>
        </Card>
      ) : (
        <div className="grid-3">
          {groups.map((group, index) => (
            <Card key={group.title} title={group.title}>
              {group.items.map((item, itemIndex) => (
                <div className="info-row" key={`${item}-${itemIndex}`}>
                  <span>{item}</span><strong>+Rp0</strong>
                </div>
              ))}
              <button
                type="button"
                className="btn btn-small"
                style={{ marginTop: 12 }}
                onClick={() => addOption(index)}
              >
                + Tambah Pilihan
              </button>
            </Card>
          ))}
        </div>
      )}

      <div style={{ marginTop: 18 }}>
        <SampleNote>
          {apiOnline
            ? "Perubahan status dan harga tersimpan di database SQLite dan tampil di katalog. Pilihan opsi tambahan masih berupa state lokal."
            : "Perubahan status, harga, dan opsi tersimpan di sesi browser ini. Sinkronisasi ke Customer Version memerlukan backend."}
        </SampleNote>
      </div>
    </>
  );
}
