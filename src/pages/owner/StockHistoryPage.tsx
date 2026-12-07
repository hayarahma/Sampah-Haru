import { Link } from "react-router-dom";
import { PageHeader } from "../../components/ui";
import { useApp } from "../../context/AppContext";

export function StockHistoryPage() {
  const { movements, getIngredient } = useApp();

  return (
    <>
      <PageHeader
        eyebrow="Audit trail"
        title="Riwayat Perubahan Stok"
        description="Setiap perubahan stok tercatat agar dapat ditelusuri."
        action={<Link to="/owner/stock" className="btn">← Kembali ke Stok</Link>}
      />
      <div className="card">
        {movements.length === 0 ? (
          <p className="muted">Belum ada riwayat perubahan stok.</p>
        ) : (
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
                {movements.map((movement) => (
                  <tr key={movement.id}>
                    <td>{movement.time}</td>
                    <td>{getIngredient(movement.ingredientId)?.name ?? movement.ingredientId}</td>
                    <td className={movement.change < 0 ? "strong" : "profit-positive strong"}>
                      {movement.change > 0 ? "+" : ""}{movement.change}
                    </td>
                    <td><span className="source-pill">{movement.source}</span></td>
                    <td className="muted">{movement.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
