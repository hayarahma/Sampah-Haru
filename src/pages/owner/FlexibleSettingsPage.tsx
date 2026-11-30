import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, PageHeader, SampleNote, StatusBadge } from "../../components/ui";
import { useApp } from "../../context/AppContext";
import { pageContentOptions, type PageContent } from "../../data/sampleData";

const sections = [
  {
    number: "01",
    title: "Profil & Jam Operasional Bisnis",
    fields: [
      ["Nama Brand", "Sampaharu Coffee"],
      ["Nama Outlet", "Cabang Utama"],
      ["Jam Operasional", "07.00 - 21.00 WIB"],
      ["Status Buka/Tutup", "Buka"],
    ],
  },
  {
    number: "02",
    title: "Varian & Opsi Kustomisasi Produk",
    fields: [
      ["Suhu", "Dingin, Hot"],
      ["Tingkat Manis", "Normal, Less Sugar, No Sugar"],
      ["Ukuran", "Regular, Large"],
      ["Add-on", "Extra Espresso Shot"],
    ],
  },
  {
    number: "03",
    title: "Resep & Takaran Bahan per Produk",
    fields: [
      ["Produk", "Kopi Susu Signature"],
      ["Kopi", "18 gram"],
      ["Susu", "150 ml"],
      ["Gula Aren", "20 ml"],
    ],
  },
  {
    number: "04",
    title: "Parameter Persediaan & Supplier",
    fields: [
      ["Safety Stock", "25 kg"],
      ["ROP", "40 kg"],
      ["Lead Time", "2 hari"],
      ["Supplier", "Kopi Nusantara"],
    ],
  },
  {
    number: "05",
    title: "Metode Pembayaran, Promo & Biaya",
    fields: [
      ["Metode Aktif", "Tunai, QRIS"],
      ["Kode Promo", "SAMPAHARU10"],
      ["Biaya Kemasan", "Rp 2.000"],
      ["Biaya Layanan", "Rp 1.500"],
    ],
  },
] as const;

const valuesFromSettings = (settings: string[][][]) =>
  settings.map((section) => section.map((field) => field[1] ?? ""));

export function FlexibleSettingsPage() {
  const { flexSettings, pageContents, saveFlexSettings, updatePageContent, apiOnline } = useApp();
  const [values, setValues] = useState<string[][]>(() => valuesFromSettings(flexSettings));
  const [message, setMessage] = useState("");
  const [selectedPage, setSelectedPage] = useState(pageContentOptions[0].key);
  const [draftContent, setDraftContent] = useState<PageContent>(() => {
    const first = pageContents.find((item) => item.pageKey === pageContentOptions[0].key);
    return first ?? { pageKey: pageContentOptions[0].key, title: "", subtitle: "", body: "" };
  });
  const [savingContent, setSavingContent] = useState(false);

  useEffect(() => {
    setValues(valuesFromSettings(flexSettings));
  }, [flexSettings]);

  useEffect(() => {
    const current = pageContents.find((item) => item.pageKey === selectedPage);
    setDraftContent(
      current ?? { pageKey: selectedPage, title: "", subtitle: "", body: "" },
    );
  }, [pageContents, selectedPage]);

  const changeValue = (sectionIndex: number, fieldIndex: number, value: string) => {
    setValues((current) =>
      current.map((section, sIndex) =>
        sIndex === sectionIndex
          ? section.map((field, fIndex) => (fIndex === fieldIndex ? value : field))
          : section,
      ),
    );
  };

  const saveSettings = async () => {
    const payload = values.map((section, sectionIndex) =>
      section.map(
        (value, fieldIndex) =>
          [sections[sectionIndex].fields[fieldIndex][0] as string, value] as [string, string],
      ),
    );
    await saveFlexSettings(payload);
    setMessage(
      apiOnline
        ? "Pengaturan fleksibel tersimpan di database SQLite."
        : "Pengaturan fleksibel tersimpan di sesi browser ini.",
    );
  };

  const saveContent = async () => {
    setSavingContent(true);
    try {
      await updatePageContent(selectedPage, {
        title: draftContent.title,
        subtitle: draftContent.subtitle,
        body: draftContent.body,
      });
      const label =
        pageContentOptions.find((item) => item.key === selectedPage)?.label ?? selectedPage;
      setMessage(
        `${label} berhasil diperbarui. Teks akan tampil pada halaman terkait${
          apiOnline ? " dari SQLite" : " di sesi browser"
        }.`,
      );
    } finally {
      setSavingContent(false);
    }
  };

  const selectedLabel =
    pageContentOptions.find((item) => item.key === selectedPage)?.label ?? selectedPage;

  return (
    <>
      <PageHeader
        eyebrow="Multi-owner"
        title="Pengaturan Fleksibel Multi-Owner"
        description="Nilai usaha dan isi teks tiap halaman dapat diubah owner dan tersimpan di database."
        action={<Link to="/owner/settings" className="btn">Pengaturan Umum</Link>}
      />

      {message && (
        <div className="note note-success transaction-alert">
          <span>✅ {message}</span>
          <button type="button" onClick={() => setMessage("")}>
            Tutup
          </button>
        </div>
      )}

      <Card
        title="Editor Konten Halaman"
        action={<StatusBadge status="Aktif" />}
        className="flex-content-card"
      >
        <p className="muted small">
          Pilih halaman, lalu ubah judul, subtitle, dan paragraf. Perubahan tampil otomatis pada
          halaman customer maupun owner.
        </p>
        <div className="flex-content-editor">
          <div className="field">
            <label>Halaman</label>
            <select
              value={selectedPage}
              onChange={(event) => setSelectedPage(event.target.value)}
            >
              {pageContentOptions.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Judul Halaman</label>
            <input
              value={draftContent.title}
              onChange={(event) =>
                setDraftContent((current) => ({ ...current, title: event.target.value }))
              }
            />
          </div>
          <div className="field">
            <label>Subtitle</label>
            <input
              value={draftContent.subtitle}
              onChange={(event) =>
                setDraftContent((current) => ({ ...current, subtitle: event.target.value }))
              }
              placeholder="Contoh: Pesan minuman favorit Anda hari ini"
            />
          </div>
          <div className="field flex-field-wide">
            <label>Isi / Paragraf Halaman</label>
            <textarea
              rows={4}
              value={draftContent.body}
              onChange={(event) =>
                setDraftContent((current) => ({ ...current, body: event.target.value }))
              }
              placeholder={`Tulis konten yang akan tampil di halaman ${selectedLabel}...`}
            />
          </div>
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={savingContent}
            onClick={() => void saveContent()}
          >
            {savingContent ? "Menyimpan..." : "Simpan Konten Halaman"}
          </button>
        </div>
      </Card>

      <div className="grid-2 flex-settings-grid">
        {sections.map((section, sectionIndex) => (
          <Card
            key={section.number}
            title={`${section.number}. ${section.title}`}
            action={<StatusBadge status="Aktif" />}
          >
            {section.fields.map(([label], fieldIndex) => (
              <div className="field" key={label}>
                <label>{label}</label>
                <input
                  value={values[sectionIndex]?.[fieldIndex] ?? ""}
                  onChange={(event) =>
                    changeValue(sectionIndex, fieldIndex, event.target.value)
                  }
                />
              </div>
            ))}
          </Card>
        ))}
      </div>
      <div className="row" style={{ marginTop: 20 }}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void saveSettings()}
        >
          Simpan Pengaturan Usaha
        </button>
        <Link to="/owner" className="btn">Kembali ke Dashboard</Link>
      </div>
      <div style={{ marginTop: 16 }}>
        <SampleNote>
          {apiOnline
            ? "Pengaturan usaha dan konten halaman tersimpan di database SQLite, bukan hanya sesi browser."
            : "API tidak aktif. Perubahan tersimpan di sesi browser hingga server tersedia."}
        </SampleNote>
      </div>
    </>
  );
}
