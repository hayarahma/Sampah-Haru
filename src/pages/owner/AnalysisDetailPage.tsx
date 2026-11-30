import { Link } from "react-router-dom";
import { Card, PageHeader, SampleNote } from "../../components/ui";

export function AnalysisDetailPage() {
  return (
    <>
      <PageHeader
        eyebrow="Detail perhitungan"
        title="Dasar Perhitungan EOQ"
        description="Contoh perhitungan untuk Biji Kopi House Blend."
        action={<Link to="/owner/analysis" className="btn">← Kembali ke Analisis</Link>}
      />
      <div className="grid-2">
        <Card title="Biji Kopi House Blend">
          <div className="info-row"><span className="muted">Kebutuhan tahunan (D)</span><strong>525.600 g</strong></div>
          <div className="info-row"><span className="muted">Biaya pemesanan (S)</span><strong>Rp 85.000 / order</strong></div>
          <div className="info-row"><span className="muted">Biaya penyimpanan (H)</span><strong>Rp 6 / g / tahun</strong></div>
          <div className="info-row"><span className="muted">EOQ</span><strong>3.861 g</strong></div>
          <div className="info-row"><span className="muted">Safety Stock</span><strong>1.500 g</strong></div>
          <div className="info-row"><span className="muted">Reorder Point</span><strong>3.000 g</strong></div>
        </Card>

        <div className="stack">
          <Card title="Formula">
            <div className="note">
              EOQ = √(2 × D × S / H)
            </div>
            <div className="note">
              Safety Stock = (lead time maksimum − lead time rata-rata) × pemakaian harian
            </div>
            <div className="note">
              ROP = (lead time rata-rata × pemakaian harian) + Safety Stock
            </div>
          </Card>

          <Card title="Data yang Masih Dibutuhkan">
            <div className="small muted">
              Untuk bahan dengan data belum lengkap, Owner perlu mengisi:
            </div>
            <div className="info-row"><span>Biaya pemesanan per order</span><strong>Wajib</strong></div>
            <div className="info-row"><span>Biaya penyimpanan per unit</span><strong>Wajib</strong></div>
            <div className="info-row"><span>Lead time rata-rata & maksimum</span><strong>Wajib</strong></div>
            <div className="info-row"><span>Pemakaian harian aktual</span><strong>Wajib</strong></div>
          </Card>
        </div>
      </div>
      <div style={{ marginTop: 18 }}>
        <SampleNote>
          Hasil ini adalah contoh dari desain. Sistem nyata sebaiknya menghitung otomatis
          dari transaksi dan data supplier yang terverifikasi.
        </SampleNote>
      </div>
    </>
  );
}
