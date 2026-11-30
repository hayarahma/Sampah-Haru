import { useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader, SampleNote } from "../../components/ui";

type ProfileKey = "name" | "email" | "phone" | "role";

export function ProfilePage() {
  const [editing, setEditing] = useState(false);
  const [profile, setProfile] = useState({
    name: "Haya Alima",
    email: "",
    phone: "",
  });
  const [saveNote, setSaveNote] = useState(
    "Form edit profil memerlukan backend dan data akun asli. Belum diaktifkan.",
  );
  const [accountNote, setAccountNote] = useState(
    "Pengelolaan kata sandi dan preferensi akun belum ditentukan.",
  );

  const initials = profile.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "HA";

  const fields: Array<{ key: ProfileKey; label: string; value: string }> = [
    { key: "name", label: "Nama", value: profile.name },
    {
      key: "email",
      label: "Email",
      value: profile.email || "[Email belum diisi]",
    },
    {
      key: "phone",
      label: "Nomor WhatsApp",
      value: profile.phone || "[Nomor resmi belum diisi]",
    },
    { key: "role", label: "Role", value: "Customer" },
  ];

  const changeValue = (key: ProfileKey, value: string) => {
    if (key === "role") return;
    setProfile((current) => ({ ...current, [key]: value }));
  };

  const toggleEdit = () => {
    if (editing) {
      setSaveNote("Perubahan profil tersimpan di sesi browser ini.");
    }
    setEditing((current) => !current);
  };

  return (
    <div className="container page">
      <PageHeader
        eyebrow="Akun customer"
        title="Profil Customer"
        description="Data akun dan akses ke pesanan yang sudah dibuat."
      />
      <div className="grid-2">
        <div className="card">
          <div className="row">
            <div
              className="cart-thumb"
              style={{ width: 64, height: 64, flexBasis: 64, fontSize: 22 }}
            >
              {initials}
            </div>
            <div>
              <div className="strong">{profile.name}</div>
              <div className="small muted">Data contoh dari prototype</div>
            </div>
          </div>
          <div style={{ marginTop: 20 }}>
            {fields.map((field) => (
              <div className="field" key={field.key}>
                <label>{field.label}</label>
                <input
                  value={field.value}
                  readOnly={!editing || field.key === "role"}
                  onChange={(event) => changeValue(field.key, event.target.value)}
                />
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-primary" onClick={toggleEdit}>
            {editing ? "Simpan Perubahan" : "Ubah Data Profil"}
          </button>
          <div style={{ marginTop: 14 }}>
            <SampleNote>{saveNote}</SampleNote>
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <h3>Pesanan Saya</h3>
            <p className="muted small">
              Lihat status dan rincian pesanan terakhir Anda.
            </p>
            <Link to="/status" className="btn" style={{ marginTop: 12 }}>
              Lihat Status Pesanan
            </Link>
          </div>
          <div className="card">
            <h3>Akun & Keamanan</h3>
            <p className="muted small">{accountNote}</p>
            <button
              type="button"
              className="btn"
              style={{ marginTop: 12 }}
              onClick={() =>
                setAccountNote(
                  "Fitur pengelolaan akun memerlukan backend dan belum diaktifkan.",
                )
              }
            >
              Kelola Akun
            </button>
          </div>
          <Link to="/" className="btn">
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    </div>
  );
}
