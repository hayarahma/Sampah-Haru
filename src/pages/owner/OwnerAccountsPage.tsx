import { useEffect, useState, type FormEvent } from "react";
import { Card, PageHeader, SampleNote, StatusBadge } from "../../components/ui";
import {
  addOwnerAccount,
  changeOwnerPassword,
  deleteOwnerAccount,
  listOwnerAccounts,
  type OwnerAccountsState,
} from "../../context/AppContext";

const emptyState: OwnerAccountsState = {
  canRegister: false,
  maxOwners: 5,
  currentUserId: null,
  owners: [],
};

export function OwnerAccountsPage() {
  const [state, setState] = useState<OwnerAccountsState>(emptyState);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [adding, setAdding] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changing, setChanging] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listOwnerAccounts();
      setState(data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal memuat akun Owner.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const submitAdd = async (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!newEmail.trim() || !newPassword) {
      setError("Email dan kata sandi awal wajib diisi.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Kata sandi awal minimal 8 karakter.");
      return;
    }
    setAdding(true);
    try {
      const next = await addOwnerAccount(newEmail.trim(), newPassword);
      setState(next);
      setNewEmail("");
      setNewPassword("");
      setMessage("Akun Owner baru berhasil ditambahkan.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal menambah akun Owner.");
    } finally {
      setAdding(false);
    }
  };

  const submitDelete = async (id: string, email: string) => {
    setMessage("");
    setError("");
    const ok = window.confirm(`Hapus akses Owner untuk ${email}?`);
    if (!ok) return;
    try {
      const next = await deleteOwnerAccount(id);
      setState(next);
      setMessage(`Akses Owner ${email} dihapus.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal menghapus akun Owner.");
    }
  };

  const submitChangePassword = async (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!currentPassword || !nextPassword) {
      setError("Password lama dan password baru wajib diisi.");
      return;
    }
    if (nextPassword.length < 8) {
      setError("Kata sandi baru minimal 8 karakter.");
      return;
    }
    if (nextPassword !== confirmPassword) {
      setError("Konfirmasi kata sandi baru tidak sama.");
      return;
    }
    setChanging(true);
    try {
      const result = await changeOwnerPassword(currentPassword, nextPassword);
      setCurrentPassword("");
      setNextPassword("");
      setConfirmPassword("");
      setMessage(result.message || "Kata sandi berhasil diubah.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal mengubah kata sandi.");
    } finally {
      setChanging(false);
    }
  };

  const currentEmail = state.owners.find((owner) => owner.isCurrent)?.email ?? "-";
  const slotsUsed = state.owners.length;
  const slotsLeft = Math.max(0, state.maxOwners - slotsUsed);

  return (
    <>
      <PageHeader
        eyebrow="Keamanan"
        title="Kelola Akun Owner"
        description="Kelola maksimal 5 akun Owner per tenant. Password disimpan sebagai hash PBKDF2 di D1."
      />

      {message && <div className="note" style={{ marginBottom: 16 }}>{message}</div>}
      {error && <div className="note note-danger" style={{ marginBottom: 16 }}>{error}</div>}

      <div className="grid-2">
        <Card
          title="Daftar Akun Owner"
          action={<StatusBadge status={`${slotsUsed}/${state.maxOwners} terpakai`} />}
        >
          {loading ? (
            <p className="muted">Memuat akun...</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Peran</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {state.owners.map((owner) => {
                    const isLast = state.owners.length <= 1;
                    const blocked = owner.isCurrent || isLast;
                    return (
                      <tr key={owner.id}>
                        <td>
                          <strong>{owner.email}</strong>
                          {owner.isCurrent && <div className="small muted">Sedang login</div>}
                        </td>
                        <td>{owner.role}</td>
                        <td><StatusBadge status={owner.isCurrent ? "Aktif" : "Aktif"} /></td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-small"
                            disabled={blocked}
                            onClick={() => void submitDelete(owner.id, owner.email)}
                            title={
                              owner.isCurrent
                                ? "Akun yang sedang dipakai login tidak bisa dihapus."
                                : isLast
                                  ? "Owner terakhir tidak bisa dihapus."
                                  : "Hapus akses owner"
                            }
                          >
                            Hapus Email
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <SampleNote>
            Maksimal {state.maxOwners} email Owner aktif per tenant. Slot tersisa: {slotsLeft}.
            Akun yang sedang login dan Owner terakhir tidak bisa dihapus.
          </SampleNote>
        </Card>

        <Card title="Tambah Email Owner Baru">
          <form onSubmit={submitAdd}>
            <div className="field">
              <label htmlFor="owner-email">Email Owner baru</label>
              <input
                id="owner-email"
                type="email"
                value={newEmail}
                onChange={(event) => setNewEmail(event.target.value)}
                placeholder="owner2@sampaharu.co"
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label htmlFor="owner-password">Kata sandi awal</label>
              <input
                id="owner-password"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="Minimal 8 karakter"
                autoComplete="new-password"
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={adding || slotsLeft <= 0}
            >
              {adding ? "Menambahkan..." : "Tambah Owner"}
            </button>
            {slotsLeft <= 0 && (
              <p className="small muted" style={{ marginTop: 10 }}>
                Batas 5 akun Owner aktif sudah tercapai.
              </p>
            )}
          </form>
        </Card>
      </div>

      <div style={{ marginTop: 20 }}>
        <Card title="Ubah Kata Sandi">
          <p className="small muted" style={{ marginBottom: 12 }}>
            Akun: <strong>{currentEmail}</strong>. Password lama akan diverifikasi sebelum password baru disimpan.
          </p>
          <form onSubmit={submitChangePassword} style={{ maxWidth: 520 }}>
            <div className="field">
              <label htmlFor="current-password">Password lama</label>
              <input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
              />
            </div>
            <div className="field">
              <label htmlFor="next-password">Password baru</label>
              <input
                id="next-password"
                type="password"
                value={nextPassword}
                onChange={(event) => setNextPassword(event.target.value)}
                placeholder="Minimal 8 karakter"
                autoComplete="new-password"
              />
            </div>
            <div className="field">
              <label htmlFor="confirm-next-password">Konfirmasi password baru</label>
              <input
                id="confirm-next-password"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={changing}>
              {changing ? "Menyimpan..." : "Simpan Password Baru"}
            </button>
          </form>
          <SampleNote>
            Setelah password diubah, sesi login lain pada akun ini akan dicabut. Sesi yang sedang dipakai tetap aktif.
          </SampleNote>
        </Card>
      </div>
    </>
  );
}
