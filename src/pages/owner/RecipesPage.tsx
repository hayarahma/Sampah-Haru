import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, PageHeader, SampleNote } from "../../components/ui";
import { useApp } from "../../context/AppContext";
import type { Recipe, RecipeItem } from "../../data/sampleData";

function RecipeCard({ recipe }: { recipe: Recipe }) {
  const { getProduct, getIngredient, updateRecipe, apiOnline } = useApp();
  const [items, setItems] = useState<RecipeItem[]>(() =>
    recipe.items.map((item) => ({ ...item })),
  );
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const product = getProduct(recipe.productId);

  const addIngredient = () => {
    setItems((current) => [...current, { ingredientId: "es", amount: 100, unit: "g" }]);
  };

  const removeLast = () => {
    setItems((current) => (current.length > 1 ? current.slice(0, -1) : current));
  };

  const changeAmount = (index: number, value: string) => {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return;
    setItems((current) =>
      current.map((item, position) =>
        position === index ? { ...item, amount } : item,
      ),
    );
  };

  const finishEdit = async () => {
    if (!editing) {
      setEditing(true);
      return;
    }
    await updateRecipe(recipe.productId, items);
    setEditing(false);
    setMessage(
      apiOnline
        ? "Takaran tersimpan di database SQLite."
        : "Takaran tersimpan di sesi browser ini.",
    );
  };

  return (
    <Card
      title={product?.name ?? recipe.productId}
      action={<span className="badge badge-neutral">{items.length} bahan</span>}
    >
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Bahan Baku</th>
              <th>Takaran per Porsi</th>
              <th>Satuan</th>
              <th>Stok Saat Ini</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => {
              const ingredient = getIngredient(item.ingredientId);
              return (
                <tr key={`${item.ingredientId}-${index}`}>
                  <td>{ingredient?.name ?? item.ingredientId}</td>
                  <td>
                    {editing ? (
                      <input
                        type="number"
                        value={item.amount}
                        onChange={(event) => changeAmount(index, event.target.value)}
                        style={{ width: 90, minHeight: 30, padding: "4px 8px" }}
                      />
                    ) : (
                      item.amount
                    )}
                  </td>
                  <td>{item.unit}</td>
                  <td>
                    {ingredient?.stock} {ingredient?.unit}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button type="button" className="btn btn-small" onClick={addIngredient}>
          + Tambah Bahan
        </button>
        <button type="button" className="btn btn-small" onClick={finishEdit}>
          {editing ? "Simpan Takaran" : "Edit Takaran"}
        </button>
        <button type="button" className="btn btn-small btn-danger" onClick={removeLast}>
          Hapus
        </button>
      </div>
      {message && <div className="small muted" style={{ marginTop: 10 }}>{message}</div>}
    </Card>
  );
}

export function RecipesPage() {
  const { recipeList, apiOnline } = useApp();
  return (
    <>
      <PageHeader
        eyebrow="Komposisi bahan"
        title="Resep & Komposisi Bahan"
        description="Satu produk dapat memakai banyak bahan; satu bahan dapat dipakai banyak produk."
        action={<Link to="/owner/stock" className="btn">Kelola Stok Bahan</Link>}
      />

      <div className="stack">
        {recipeList.map((recipe) => (
          <RecipeCard key={recipe.productId} recipe={recipe} />
        ))}
      </div>

      <div style={{ marginTop: 20 }}>
        <SampleNote>
          {apiOnline
            ? "Takaran resep tersimpan di database SQLite dan dipakai untuk pengurangan stok setelah pembayaran dikonfirmasi."
            : "API belum berjalan. Perubahan takaran tersimpan di sesi browser ini sampai server dinyalakan."}
        </SampleNote>
      </div>
    </>
  );
}
