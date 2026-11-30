import { Link } from "react-router-dom";
import { PageHeader, SampleNote } from "../../components/ui";
import { useApp } from "../../context/AppContext";
import { stockMovements } from "../../data/sampleData";

export function StockHistoryPage() {
  const { movements, getIngredient } = useApp();
  const all = [...movements, ...stockMovements];

  return (
    <>
      <PageHeader
        eyebrow="Audit trail"
        title="Riwayat Perubahan Stok"
        description="Setiap perubahan stok seharusnya dapat ditelusuri."
        action={<Link to="/owner/stock" className="btn">← Kembali ke Stok</Link>}
      />
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Bahan</th>
                <th>Perubahan</th>
                <th>Sumber</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {all.map((movement) => (
                <tr key={movement.id}>
                  <td>{movement.time}</td>
                  <td>{getIngredient(movement.ingredientId)?.name ?? movement.ingredientId}</td>
                  <td className={movement.change < 0 ? "strong" : ""} style={{ color: movement.change < 0 ? "var(--danger-text)" : "var(--success-text)" }}>
                    {movement.change > 0 ? "+" : ""}{movement.change}
                  </td>
                  <td>{movement.source}</td>
                  <td>{movement.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <SampleNote>
          Baris bertanda "Simulasi lokal" dibuat oleh checkout di browser ini dan akan hilang
          setelah halaman dimuat ulang. Data bawaan adalah contoh dari desain Pen.dev.
        </SampleNote>
      </div>
    </>
  );
}
