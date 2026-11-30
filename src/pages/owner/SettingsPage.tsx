import { Link } from "react-router-dom";
import { Card, PageHeader, SampleNote, StatusBadge } from "../../components/ui";

export function SettingsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Konfigurasi"
        title="Pengaturan"
        description="Sinkronisasi, pembayaran, akses staf, dan parameter persediaan."
        action={<Link to="/owner/flexible-settings" className="btn">Pengaturan Fleksibel</Link>}
      />
      <div className="grid-2">
        <Card title="Sinkronisasi Customer Version">
          <div className="info-row"><span>Harga & status produk</span><StatusBadge status="Aktif" /></div>
          <div className="info-row"><span>Jam operasional</span><StatusBadge status="Aktif" /></div>
          <div className="info-row"><span>Notifikasi barista</span><StatusBadge status="Menunggu data" /></div>
          <SampleNote>
            Pengiriman notifikasi dan struk digital membutuhkan konfigurasi WhatsApp resmi.
          </SampleNote>
        </Card>

        <Card title="Metode Pembayaran">
          <div className="info-row"><span>Tunai di outlet</span><StatusBadge status="Aktif" /></div>
          <div className="info-row"><span>QRIS</span><StatusBadge status="Aktif" /></div>
          <div className="info-row"><span>Transfer bank</span><StatusBadge status="Nonaktif" /></div>
        </Card>

        <Card title="Akses & Peran">
          <div className="info-row"><span>Owner</span><StatusBadge status="Aktif" /></div>
          <div className="info-row"><span>Barista</span><StatusBadge status="Aktif" /></div>
          <div className="info-row"><span>Gudang & Purchasing</span><StatusBadge status="Aktif" /></div>
        </Card>

        <Card title="Parameter Persediaan">
          <div className="info-row"><span>Biaya Pemesanan per PO (S)</span><strong>Rp 85.000</strong></div>
          <div className="info-row"><span>Biaya Simpan Tahunan (H)</span><strong>Rp 6 / unit</strong></div>
          <div className="info-row"><span>Aturan potong stok</span><strong>Setelah bayar berhasil</strong></div>
          <div className="note">
            Idempotensi per ID transaksi wajib ditambahkan pada implementasi backend.
          </div>
        </Card>
      </div>
    </>
  );
}
