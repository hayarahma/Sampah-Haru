import { useEffect, useState, type FormEvent } from "react";
import { Card, PageHeader, StatusBadge } from "../../components/ui";
import {
  addOwnerAccount,
  changeOwnerPassword,
  deleteOwnerAccount,
  isDemoOwnerMode,
  listOwnerAccounts,
  updateOwnerAccount,
  type OwnerAccount,
  type OwnerAccountsState,
} from "../../context/AppContext";

const DEMO_OWNER_ACCOUNTS: OwnerAccountsState = {
  canRegister: true,
  maxOwners: 5,
  activeCount: 2,
  slotsLeft: 3,
  currentUserId: "demo-owner-1",
  currentIsMain: true,
  owners: [
    { id: "demo-owner-1", email: "owner@sampaharu.local", name: "Main Owner (Demo)", role: "main_owner", isMain: true, status: "active", createdAt: Date.now() - 86400000, isCurrent: true },
    { id: "demo-owner-2", email: "kasir@sampaharu.local", name: "Kasir Demo", role: "owner", isMain: false, status: "active", createdAt: Date.now() - 3600000, isCurrent: false },
  ],
  inactiveOwners: [],
};

const emptyState: OwnerAccountsState = {
  canRegister: false,
  maxOwners: 5,
  currentUserId: null,
  owners: [],
  inactiveOwners: [],
};

function formatDate(timestamp?: number) {
  if (!timestamp || !Number.isFinite(timestamp)) return "-";
  try {
    return new Date(timestamp).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "-";
  }
}

export function OwnerAccountsPage() {
  const [state, setState] = useState<OwnerAccountsState>(emptyState);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [adding, setAdding] = useState(false);

  const [editing, setEditing] = useState<OwnerAccount | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editStatus, setEditStatus] = useState<"active" | "disabled">("active");
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingTarget, setDeletingTarget] = useState<OwnerAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [changing, setChanging] = useState(false);

  const demoMode = isDemoOwnerMode();
  const load = async () => {
    setLoading(true);
    setError("");
    if (demoMode) {
      setState(DEMO_OWNER_ACCOUNTS);
      setLoading(false);
      return;
    }
    try {
      setState(await listOwnerAccounts());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal memuat akun Owner.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const isMain = Boolean(state.currentIsMain);
  const slotsUsed = state.activeCount ?? state.owners.length;
  const slotsLeft = state.slotsLeft ?? Math.max(0, state.maxOwners - slotsUsed);
  const inactiveOwners = state.inactiveOwners ?? [];

  const submitAdd = async (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    setError("");
    if (demoMode) {
      setError("Mode demo: perubahan akun owner dinonaktifkan.");
      return;
    }
    if (!isMain) {
      setError("Hanya Main Owner yang dapat menambah akun Owner.");
      return;
    }
    if (!newName.trim() || !newEmail.trim() || !newPassword) {
      setError("Nama, email, dan kata sandi awal wajib diisi.");
      return;
    }
    if (newUsername.trim() && !/^[a-z0-9._-]{3,32}$/.test(newUsername.trim().toLowerCase())) {
      setError("Username 3-32 karakter, hanya huruf kecil, angka, titik, garis bawah, atau strip.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Kata sandi awal minimal 8 karakter.");
      return;
    }
    setAdding(true);
    try {
      setState(await addOwnerAccount(newName.trim(), newEmail.trim(), newPassword, newUsername.trim().toLowerCase()));
      setNewName("");
      setNewEmail("");
      setNewUsername("");
      setNewPassword("");
      setMessage("Akun Owner baru berhasil ditambahkan dan langsung aktif.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal menambah akun Owner.");
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (owner: OwnerAccount) => {
    setEditing(owner);
    setEditName(owner.name || "");
    setEditEmail(owner.email || "");
    setEditUsername(owner.username || "");
    setEditStatus(owner.status === "disabled" ? "disabled" : "active");
    setMessage("");
    setError("");
  };

  const submitEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    if (demoMode) {
      setError("Mode demo: perubahan akun owner dinonaktifkan.");
      return;
    }
    if (!isMain) {
      setError("Hanya Main Owner yang dapat mengedit akun Owner.");
      return;
    }
    if (!editName.trim() || !editEmail.trim()) {
      setError("Nama dan email wajib diisi.");
      return;
    }
    if (editUsername.trim() && !/^[a-z0-9._-]{3,32}$/.test(editUsername.trim().toLowerCase())) {
      setError("Username 3-32 karakter, hanya huruf kecil, angka, titik, garis bawah, atau strip.");
      return;
    }
    setSavingEdit(true);
    setError("");
    setMessage("");
    try {
      const payload: { name: string; email: string; username?: string; status?: "active" | "disabled" } = {
        name: editName.trim(),
        email: editEmail.trim(),
        username: editUsername.trim().toLowerCase(),
      };
      if (!editing.isMain) {
        payload.status = editStatus;
      }
      setState(await updateOwnerAccount(editing.id, payload));
      setMessage("Akun Owner berhasil diperbarui.");
      setEditing(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal memperbarui akun Owner.");
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingTarget) return;
    setMessage("");
    setError("");
    if (demoMode) {
      setError("Mode demo: perubahan akun owner dinonaktifkan.");
      setDeletingTarget(null);
      return;
    }
    if (!isMain) {
      setError("Hanya Main Owner yang dapat menghapus akun Owner.");
      setDeletingTarget(null);
      return;
    }
    if (deletingTarget.isMain) {
      setError("Main Owner tidak dapat dihapus.");
      setDeletingTarget(null);
      return;
    }
    setDeleting(true);
    try {
      setState(await deleteOwnerAccount(deletingTarget.id));
      setMessage(`Akun Owner ${deletingTarget.email} dihapus dan seluruh sesinya telah dicabut.`);
      if (editing?.id === deletingTarget.id) setEditing(null);
      setDeletingTarget(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal menghapus akun Owner.");
    } finally {
      setDeleting(false);
    }
  };

  const submitChangePassword = async (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    setError("");
    if (demoMode) {
      setError("Mode demo: ubah kata sandi dinonaktifkan.");
      return;
    }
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

  const currentOwner = state.owners.find((o) => o.isCurrent);
  const currentEmail = currentOwner?.email ?? "-";

  return (
    <>
      <PageHeader
        eyebrow="Keamanan & Akses"
        title="Kelola Akun Owner"
        description="Maksimal 5 akun Owner aktif per tenant (1 Main Owner dan maksimal 4 Owner tambahan)."
        action={<StatusBadge status={`${slotsUsed}/${state.maxOwners} aktif`} />}
      />

      {!loading && !isMain && (
        <div className="note note-warning" style={{ marginBottom: 16 }}>
          Anda masuk sebagai <strong>Owner</strong>. Pengelolaan akun Owner (tambah, edit, ubah status, dan hapus akun) hanya dapat dilakukan oleh <strong>Main Owner</strong>.
        </div>
      )}

      {message && <div className="note note-success" style={{ marginBottom: 16 }}>{message}</div>}
      {error && <div className="note note-danger" style={{ marginBottom: 16 }}>{error}</div>}

      <div className={isMain ? "grid-2" : "stack"}>
        <Card title="Daftar Akun Owner">
          {loading ? (
            <p className="muted">Memuat akun...</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Tanggal Daftar</th>
                    {isMain && <th>Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {state.owners.map((owner) => (
                    <tr key={owner.id}>
                      <td>
                        <strong>{owner.name || "-"}</strong>
                        {owner.isCurrent && <div className="small muted">Sedang login</div>}
                      </td>
                      <td>{owner.email}</td>
                      <td>
                        <span className={`badge ${owner.isMain ? "badge-ok" : "badge-info"}`}>
                          {owner.isMain ? "Main Owner" : "Owner"}
                        </span>
                      </td>
                      <td>
                        <StatusBadge status="Aktif" />
                      </td>
                      <td className="small muted">{formatDate(owner.createdAt)}</td>
                      {isMain && (
                        <td>
                          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                            <button type="button" className="btn btn-small" onClick={() => startEdit(owner)}>
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-small btn-danger"
                              disabled={owner.isMain || owner.isCurrent}
                              onClick={() => setDeletingTarget(owner)}
                              title={
                                owner.isMain
                                  ? "Main Owner tidak dapat dihapus."
                                  : owner.isCurrent
                                    ? "Akun yang sedang login tidak bisa dihapus."
                                    : "Hapus akun Owner"
                              }
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                  {isMain &&
                    inactiveOwners.map((owner) => (
                      <tr key={owner.id}>
                        <td>
                          <strong>{owner.name || "-"}</strong>
                        </td>
                        <td>{owner.email}</td>
                        <td>
                          <span className="badge badge-neutral">Owner</span>
                        </td>
                        <td>
                          <span className="badge badge-warn">Nonaktif</span>
                        </td>
                        <td className="small muted">{formatDate(owner.createdAt)}</td>
                        <td>
                          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                            <button type="button" className="btn btn-small" onClick={() => startEdit(owner)}>
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-small btn-danger"
                              onClick={() => setDeletingTarget(owner)}
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="small muted" style={{ marginTop: 12 }}>
            Akun aktif: <strong>{slotsUsed}/{state.maxOwners}</strong> • Sisa kuota: <strong>{slotsLeft}</strong>.{" "}
            {isMain
              ? "Sebagai Main Owner, Anda dapat menambah, mengedit, menonaktifkan, atau menghapus akun Owner lain."
              : "Hubungi Main Owner jika diperlukan perubahan akun Owner."}
          </p>
        </Card>

        {isMain && (
          <div className="stack" style={{ gap: 16 }}>
            <Card title="Tambah Akun Owner">
              <form onSubmit={submitAdd}>
                <div className="field">
                  <label htmlFor="new-owner-name">Nama Lengkap</label>
                  <input
                    id="new-owner-name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Nama Owner"
                    disabled={adding || slotsLeft <= 0}
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-owner-email">Email</label>
                  <input
                    id="new-owner-email"
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="owner@sampaharu.com"
                    autoComplete="off"
                    disabled={adding || slotsLeft <= 0}
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-owner-username">Username (opsional)</label>
                  <input
                    id="new-owner-username"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="owner"
                    autoComplete="off"
                    autoCapitalize="none"
                    disabled={adding || slotsLeft <= 0}
                  />
                  <p className="small muted">Dipakai untuk login sebagai alternatif email.</p>
                </div>
                <div className="field">
                  <label htmlFor="new-owner-password">Kata Sandi Awal</label>
                  <div className="password-input-row">
                    <input
                      id="new-owner-password"
                      type={showNewPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      autoComplete="new-password"
                      disabled={adding || slotsLeft <= 0}
                    />
                    <button
                      type="button"
                      className="btn btn-small password-toggle-btn"
                      onClick={() => setShowNewPassword((v) => !v)}
                    >
                      {showNewPassword ? "Sembunyikan" : "Tampil"}
                    </button>
                  </div>
                </div>
                <button type="submit" className="btn btn-primary" disabled={adding || slotsLeft <= 0}>
                  {adding ? "Menambahkan..." : "Tambah Owner"}
                </button>
                {slotsLeft <= 0 && (
                  <p className="small muted" style={{ marginTop: 10 }}>
                    Kuota 5 akun Owner aktif sudah penuh.
                  </p>
                )}
              </form>
            </Card>

            {editing && (
              <Card title={`Edit Akun: ${editing.email}`}>
                <form onSubmit={submitEdit}>
                  <div className="field">
                    <label htmlFor="edit-name">Nama Lengkap</label>
                    <input id="edit-name" value={editName} onChange={(e) => setEditName(e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="edit-email">Email</label>
                    <input id="edit-email" type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="edit-username">Username (opsional)</label>
                    <input
                      id="edit-username"
                      value={editUsername}
                      onChange={(e) => setEditUsername(e.target.value)}
                      autoCapitalize="none"
                    />
                  </div>
                  {!editing.isMain && (
                    <div className="field">
                      <label htmlFor="edit-status">Status Akun</label>
                      <select
                        id="edit-status"
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value === "disabled" ? "disabled" : "active")}
                      >
                        <option value="active">Aktif</option>
                        <option value="disabled">Nonaktif (cabut akses sementara)</option>
                      </select>
                    </div>
                  )}
                  <div className="row" style={{ gap: 8 }}>
                    <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                      {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
                    </button>
                    <button type="button" className="btn" onClick={() => setEditing(null)}>
                      Batal
                    </button>
                  </div>
                </form>
              </Card>
            )}
          </div>
        )}
      </div>

      <div style={{ marginTop: 20 }}>
        <Card title="Ubah Kata Sandi Saya">
          <p className="small muted" style={{ marginBottom: 12 }}>
            Akun: <strong>{currentEmail}</strong>. Password lama diverifikasi sebelum disimpan.
          </p>
          <form onSubmit={submitChangePassword} style={{ maxWidth: 520 }}>
            <div className="field">
              <label htmlFor="current-password">Password lama</label>
              <input
                id="current-password"
                type={showPasswords ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <div className="field">
              <label htmlFor="next-password">Password baru</label>
              <input
                id="next-password"
                type={showPasswords ? "text" : "password"}
                value={nextPassword}
                onChange={(e) => setNextPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                autoComplete="new-password"
              />
            </div>
            <div className="field">
              <label htmlFor="confirm-password">Konfirmasi password baru</label>
              <input
                id="confirm-password"
                type={showPasswords ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
              <button type="submit" className="btn btn-primary" disabled={changing}>
                {changing ? "Menyimpan..." : "Ubah Kata Sandi"}
              </button>
              <button type="button" className="btn btn-small" onClick={() => setShowPasswords((v) => !v)}>
                {showPasswords ? "Sembunyikan Password" : "Tampilkan Password"}
              </button>
            </div>
          </form>
        </Card>
      </div>

      {deletingTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="delete-owner-title">
          <div className="modal-card" style={{ width: "min(460px, 100%)" }}>
            <div className="modal-head">
              <div>
                <span className="eyebrow">Konfirmasi Penghapusan</span>
                <h3 id="delete-owner-title">Hapus Akun Owner?</h3>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Tutup"
                onClick={() => !deleting && setDeletingTarget(null)}
              >
                ×
              </button>
            </div>
            <p className="small" style={{ lineHeight: 1.6 }}>
              Anda akan menghapus akses Owner untuk <strong>{deletingTarget.name || deletingTarget.email}</strong> (
              <code>{deletingTarget.email}</code>). Semua sesi login aktif milik akun ini akan langsung dicabut.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn" disabled={deleting} onClick={() => setDeletingTarget(null)}>
                Batal
              </button>
              <button type="button" className="btn btn-danger" disabled={deleting} onClick={() => void confirmDelete()}>
                {deleting ? "Menghapus..." : "Ya, Hapus Akun"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
