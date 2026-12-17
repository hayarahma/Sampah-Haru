import { useEffect, useState, type FormEvent } from "react";
import { Card, PageHeader, StatusBadge } from "../../components/ui";
import {
  addOwnerAccount,
  approveOwnerRegistrationRequest,
  changeOwnerPassword,
  createOwnerInvite,
  deleteOwnerAccount,
  isDemoOwnerMode,
  listOwnerAccounts,
  listOwnerInvites,
  listOwnerRegistrationRequests,
  rejectOwnerRegistrationRequest,
  revokeOwnerInvite,
  updateOwnerAccount,
  type OwnerAccount,
  type OwnerAccountsState,
  type OwnerInvite,
  type OwnerRegistrationRequest,
} from "../../context/AppContext";

const PERMISSION_OPTIONS: Array<{ key: string; label: string; description: string }> = [
  { key: "transactions", label: "Transaksi", description: "Riwayat, status, dan verifikasi pembayaran" },
  { key: "products", label: "Produk", description: "Tambah, edit, dan hapus produk" },
  { key: "recipes", label: "Resep", description: "Komposisi bahan per produk" },
  { key: "stock", label: "Stok", description: "Stok bahan baku dan opname" },
  { key: "analysis", label: "Analisis", description: "EOQ, safety stock, dan ROP" },
  { key: "restock", label: "Restock", description: "Purchase order dan pengiriman reseller" },
  { key: "reports", label: "Laporan", description: "Laporan penjualan dan profitabilitas" },
  { key: "settings", label: "Pengaturan", description: "Pembayaran dan pengaturan toko" },
  { key: "menu", label: "Menu", description: "Menu dan opsi produk" },
  { key: "flexible", label: "Fleksibel", description: "Pengaturan fleksibel multi-owner" },
];
const DEFAULT_PERMISSIONS = PERMISSION_OPTIONS.map((option) => option.key);

const DEMO_OWNER_ACCOUNTS: OwnerAccountsState = {
  canRegister: true,
  maxOwners: 5,
  activeCount: 2,
  slotsLeft: 3,
  currentUserId: "demo-owner-1",
  currentIsMain: true,
  owners: [
    {
      id: "demo-owner-1",
      email: "owner@sampaharu.local",
      username: "owner",
      name: "Main Owner (Demo)",
      role: "main_owner",
      isMain: true,
      status: "active",
      permissions: DEFAULT_PERMISSIONS,
      createdAt: Date.now() - 86400000,
      isCurrent: true,
    },
    {
      id: "demo-owner-2",
      email: "kasir@sampaharu.local",
      username: "kasir",
      name: "Kasir Demo",
      role: "staff",
      isMain: false,
      status: "active",
      permissions: ["transactions", "products", "stock"],
      createdAt: Date.now() - 3600000,
      isCurrent: false,
    },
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

function formatDateTime(timestamp?: number | null) {
  if (!timestamp || !Number.isFinite(timestamp)) return "-";
  try {
    return new Date(timestamp).toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

function PermissionPicker({
  value,
  onChange,
  disabled,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const toggle = (key: string) => {
    onChange(value.includes(key) ? value.filter((item) => item !== key) : [...value, key]);
  };
  return (
    <div className="permission-grid">
      {PERMISSION_OPTIONS.map((option) => (
        <label key={option.key} className={`permission-option ${value.includes(option.key) ? "checked" : ""}`}>
          <input
            type="checkbox"
            checked={value.includes(option.key)}
            onChange={() => toggle(option.key)}
            disabled={disabled}
          />
          <span>
            <strong>{option.label}</strong>
            <span className="small muted">{option.description}</span>
          </span>
        </label>
      ))}
    </div>
  );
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
  const [newPermissions, setNewPermissions] = useState<string[]>(DEFAULT_PERMISSIONS);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [adding, setAdding] = useState(false);

  const [editing, setEditing] = useState<OwnerAccount | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editStatus, setEditStatus] = useState<"active" | "disabled">("active");
  const [editPassword, setEditPassword] = useState("");
  const [editPermissions, setEditPermissions] = useState<string[]>(DEFAULT_PERMISSIONS);
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingTarget, setDeletingTarget] = useState<OwnerAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [changing, setChanging] = useState(false);

  const [invites, setInvites] = useState<OwnerInvite[]>([]);
  const [invitePermissions, setInvitePermissions] = useState<string[]>(DEFAULT_PERMISSIONS);
  const [inviteHours, setInviteHours] = useState(72);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<{ code: string; expiresAt: number } | null>(null);
  const [copied, setCopied] = useState(false);

  const [requests, setRequests] = useState<OwnerRegistrationRequest[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [reviewing, setReviewing] = useState<OwnerRegistrationRequest | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject">("approve");
  const [reviewPermissions, setReviewPermissions] = useState<string[]>(DEFAULT_PERMISSIONS);
  const [rejectNote, setRejectNote] = useState("");
  const [reviewingBusy, setReviewingBusy] = useState(false);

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
      const data = await listOwnerAccounts();
      setState(data);
      if (data.currentIsMain) {
        await listOwnerInvites()
          .then((listing) => setInvites(listing.invites))
          .catch(() => setInvites([]));
        await listOwnerRegistrationRequests()
          .then((listing) => {
            setRequests(listing.requests);
            setPendingCount(listing.pendingCount);
          })
          .catch(() => {
            setRequests([]);
            setPendingCount(0);
          });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal memuat akun.");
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
  const capacityFull = slotsUsed >= state.maxOwners;

  const submitAdd = async (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    setError("");
    if (demoMode) {
      setError("Mode demo: perubahan akun dinonaktifkan.");
      return;
    }
    if (!isMain) {
      setError("Hanya Main Owner yang dapat menambah akun.");
      return;
    }
    if (capacityFull) {
      setError(`Kapasitas akun sudah penuh (${slotsUsed}/${state.maxOwners}). Nonaktifkan atau hapus Staff terlebih dahulu.`);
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
      setState(await addOwnerAccount(
        newName.trim(),
        newEmail.trim(),
        newPassword,
        newUsername.trim().toLowerCase(),
        newPermissions,
      ));
      setNewName("");
      setNewEmail("");
      setNewUsername("");
      setNewPassword("");
      setNewPermissions(DEFAULT_PERMISSIONS);
      setMessage("Akun Staff baru berhasil ditambahkan dan langsung aktif.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal menambah akun Staff.");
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
    setEditPermissions(owner.permissions?.length ? owner.permissions : DEFAULT_PERMISSIONS);
    setEditPassword("");
    setMessage("");
    setError("");
  };

  const submitEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    if (demoMode) {
      setError("Mode demo: perubahan akun dinonaktifkan.");
      return;
    }
    if (!isMain) {
      setError("Hanya Main Owner yang dapat mengedit akun.");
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
    if (editPassword && editPassword.length < 8) {
      setError("Kata sandi baru minimal 8 karakter.");
      return;
    }
    setSavingEdit(true);
    setError("");
    setMessage("");
    try {
      const payload: {
        name: string;
        email: string;
        username?: string;
        status?: "active" | "disabled";
        permissions?: string[];
        password?: string;
      } = {
        name: editName.trim(),
        email: editEmail.trim(),
        username: editUsername.trim().toLowerCase(),
      };
      if (!editing.isMain) {
        payload.status = editStatus;
        payload.permissions = editPermissions;
      }
      if (editPassword) payload.password = editPassword;
      setState(await updateOwnerAccount(editing.id, payload));
      setMessage(
        editPassword
          ? "Akun diperbarui dan kata sandi Staff berhasil direset."
          : "Akun berhasil diperbarui.",
      );
      setEditing(null);
      setEditPassword("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal memperbarui akun.");
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDelete = async () => {
    if (!deletingTarget) return;
    setMessage("");
    setError("");
    if (demoMode) {
      setError("Mode demo: perubahan akun dinonaktifkan.");
      setDeletingTarget(null);
      return;
    }
    if (!isMain) {
      setError("Hanya Main Owner yang dapat menghapus akun.");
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
      setMessage(`Akun ${deletingTarget.email} dihapus dan seluruh sesinya telah dicabut. Data bisnis tidak dihapus.`);
      if (editing?.id === deletingTarget.id) setEditing(null);
      setDeletingTarget(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal menghapus akun.");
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

  const startReview = (request: OwnerRegistrationRequest, action: "approve" | "reject") => {
    setReviewing(request);
    setReviewAction(action);
    setReviewPermissions(request.permissions?.length ? request.permissions : DEFAULT_PERMISSIONS);
    setRejectNote("");
    setMessage("");
    setError("");
  };

  const submitReview = async (event: FormEvent) => {
    event.preventDefault();
    if (!reviewing) return;
    setMessage("");
    setError("");
    if (demoMode) {
      setError("Mode demo: persetujuan dinonaktifkan.");
      return;
    }
    if (!isMain) {
      setError("Hanya Main Owner yang dapat menyetujui atau menolak pendaftaran.");
      return;
    }
    setReviewingBusy(true);
    try {
      if (reviewAction === "approve") {
        const result = await approveOwnerRegistrationRequest(reviewing.id, reviewPermissions);
        setMessage(`Akun ${result.account?.email || reviewing.email} disetujui dan dapat login dengan kata sandinya sendiri.`);
      } else {
        await rejectOwnerRegistrationRequest(reviewing.id, rejectNote.trim());
        setMessage(`Pendaftaran ${reviewing.email} ditolak. Akun tidak dapat login.`);
      }
      setState(await listOwnerAccounts());
      const listing = await listOwnerRegistrationRequests();
      setRequests(listing.requests);
      setPendingCount(listing.pendingCount);
      setReviewing(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal memproses pendaftaran.");
    } finally {
      setReviewingBusy(false);
    }
  };

  const submitInvite = async (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    setError("");
    setCopied(false);
    if (demoMode) {
      setError("Mode demo: undangan dinonaktifkan.");
      return;
    }
    if (capacityFull) {
      setError("Kapasitas akun sudah penuh. Undangan tidak dapat dibuat.");
      return;
    }
    setCreatingInvite(true);
    try {
      const result = await createOwnerInvite(invitePermissions, inviteHours);
      setCreatedInvite({ code: result.invite.code, expiresAt: result.invite.expiresAt });
      setMessage(result.message || "Undangan berhasil dibuat.");
      const listing = await listOwnerInvites().catch(() => null);
      if (listing) setInvites(listing.invites);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal membuat undangan.");
    } finally {
      setCreatingInvite(false);
    }
  };

  const copyInvite = async () => {
    if (!createdInvite) return;
    const link = `${window.location.origin}/owner/login?invite=${encodeURIComponent(createdInvite.code)}&mode=register`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
      setError("Tidak dapat menyalin otomatis. Salin tautan secara manual.");
    }
  };

  const handleRevokeInvite = async (invite: OwnerInvite) => {
    setMessage("");
    setError("");
    try {
      await revokeOwnerInvite(invite.id);
      setInvites((current) => current.map((item) => (item.id === invite.id ? { ...item, status: "revoked", revokedAt: Date.now() } : item)));
      setMessage("Undangan dibatalkan.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal membatalkan undangan.");
    }
  };

  const currentOwner = state.owners.find((o) => o.isCurrent);
  const currentEmail = currentOwner?.email ?? "-";

  return (
    <>
      <PageHeader
        eyebrow="Keamanan & Akses"
        title="Kelola Akun Owner"
        description="Maksimal 5 akun aktif per toko: 1 Main Owner dan maksimal 4 Staff."
        action={<StatusBadge status={`${slotsUsed}/${state.maxOwners} aktif`} />}
      />

      {!loading && !isMain && (
        <div className="note note-warning" style={{ marginBottom: 16 }}>
          Anda masuk sebagai <strong>Staff</strong>. Pengelolaan akun hanya dapat dilakukan oleh <strong>Main Owner</strong>.
        </div>
      )}

      {capacityFull && isMain && (
        <div className="note note-warning" style={{ marginBottom: 16 }}>
          Kapasitas akun sudah penuh (<strong>{slotsUsed}/{state.maxOwners}</strong>). Nonaktifkan atau hapus
          Staff terlebih dahulu untuk menambah akun baru.
        </div>
      )}

      {message && <div className="note note-success" style={{ marginBottom: 16 }}>{message}</div>}
      {error && <div className="note note-danger" style={{ marginBottom: 16 }}>{error}</div>}

      {isMain && (
        <Card
          title="Permintaan Pendaftaran Akun"
          action={<StatusBadge status={`${pendingCount} menunggu`} />}
        >
          {loading ? (
            <p className="muted">Memuat permintaan...</p>
          ) : requests.length === 0 ? (
            <p className="muted">
              Belum ada permintaan pendaftaran. Calon Staff dapat mengajukan akun melalui halaman{" "}
              <strong>/owner/register</strong>; permintaannya akan muncul di sini.
            </p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Pendaftar</th>
                    <th>Email</th>
                    <th>Username</th>
                    <th>Status</th>
                    <th>Diajukan</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((request) => (
                    <tr key={request.id}>
                      <td><strong>{request.name}</strong></td>
                      <td>{request.email}</td>
                      <td>{request.username}</td>
                      <td>
                        <span className={`badge ${
                          request.status === "pending"
                            ? "badge-warn"
                            : request.status === "approved"
                              ? "badge-ok"
                              : "badge-neutral"
                        }`}>
                          {request.status === "pending"
                            ? "Menunggu"
                            : request.status === "approved"
                              ? "Disetujui"
                              : "Ditolak"}
                        </span>
                        {request.reviewNote && <div className="small muted">{request.reviewNote}</div>}
                      </td>
                      <td className="small muted">{formatDateTime(request.createdAt)}</td>
                      <td>
                        {request.status === "pending" ? (
                          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="btn btn-small btn-primary"
                              disabled={capacityFull}
                              onClick={() => startReview(request, "approve")}
                            >
                              Setujui
                            </button>
                            <button
                              type="button"
                              className="btn btn-small btn-danger"
                              onClick={() => startReview(request, "reject")}
                            >
                              Tolak
                            </button>
                          </div>
                        ) : (
                          <span className="small muted">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {capacityFull && pendingCount > 0 && (
            <p className="small muted" style={{ marginTop: 10 }}>
              Kuota 5 akun aktif sudah penuh. Nonaktifkan atau hapus Staff sebelum menyetujui permintaan.
            </p>
          )}
          {reviewing && (
            <form
              onSubmit={submitReview}
              style={{ marginTop: 16, borderTop: "1px solid rgba(0,0,0,.08)", paddingTop: 16 }}
            >
              <h4>
                {reviewAction === "approve" ? "Setujui" : "Tolak"} pendaftaran {reviewing.email}
              </h4>
              {reviewAction === "approve" ? (
                <div className="field">
                  <label>Hak Akses Staff Saat Disetujui</label>
                  <PermissionPicker
                    value={reviewPermissions}
                    onChange={setReviewPermissions}
                    disabled={reviewingBusy}
                  />
                  <p className="small muted">
                    Kata sandi tetap menjadi milik pendaftar. Akun dibuat server hanya setelah persetujuan.
                  </p>
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="reject-note">Alasan Penolakan (opsional)</label>
                  <input
                    id="reject-note"
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    placeholder="Alasan singkat"
                    disabled={reviewingBusy}
                  />
                </div>
              )}
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="submit"
                  className={`btn btn-small ${reviewAction === "approve" ? "btn-primary" : "btn-danger"}`}
                  disabled={reviewingBusy}
                >
                  {reviewingBusy
                    ? "Memproses..."
                    : reviewAction === "approve"
                      ? "Konfirmasi Setujui"
                      : "Konfirmasi Tolak"}
                </button>
                <button type="button" className="btn btn-small" onClick={() => setReviewing(null)} disabled={reviewingBusy}>
                  Batal
                </button>
              </div>
            </form>
          )}
        </Card>
      )}

      <div className={isMain ? "grid-2" : "stack"} style={{ marginTop: 16 }}>
        <Card title="Daftar Akun">
          {loading ? (
            <p className="muted">Memuat akun...</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Email</th>
                    <th>Username</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Dibuat</th>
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
                      <td>{owner.username || <span className="muted">-</span>}</td>
                      <td>
                        <span className={`badge ${owner.isMain ? "badge-ok" : "badge-info"}`}>
                          {owner.isMain ? "Main Owner" : "Staff"}
                        </span>
                        {!owner.isMain && (
                          <div className="small muted" style={{ marginTop: 4 }}>
                            {(owner.permissions?.length || 0)} izin aktif
                          </div>
                        )}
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
                                    : "Hapus akun Staff"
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
                        <td>{owner.username || <span className="muted">-</span>}</td>
                        <td>
                          <span className="badge badge-neutral">Staff</span>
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
              ? "Main Owner dapat menambah, mengedit, mereset kata sandi, menonaktifkan, atau menghapus akun Staff."
              : "Hubungi Main Owner jika diperlukan perubahan akun."}
          </p>
        </Card>

        {isMain && (
          <div className="stack" style={{ gap: 16 }}>
            <Card title="Tambah Akun Staff">
              <form onSubmit={submitAdd}>
                <div className="field">
                  <label htmlFor="new-owner-name">Nama Lengkap</label>
                  <input
                    id="new-owner-name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Nama Staff"
                    disabled={adding || capacityFull}
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-owner-email">Email</label>
                  <input
                    id="new-owner-email"
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="staff@sampaharu.com"
                    autoComplete="off"
                    disabled={adding || capacityFull}
                  />
                </div>
                <div className="field">
                  <label htmlFor="new-owner-username">Username</label>
                  <input
                    id="new-owner-username"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value.toLowerCase())}
                    placeholder="staff"
                    autoComplete="off"
                    autoCapitalize="none"
                    disabled={adding || capacityFull}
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
                      disabled={adding || capacityFull}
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
                <div className="field">
                  <label>Hak Akses Staff</label>
                  <PermissionPicker
                    value={newPermissions}
                    onChange={setNewPermissions}
                    disabled={adding || capacityFull}
                  />
                  <p className="small muted">Pengelolaan akun selalu khusus Main Owner.</p>
                </div>
                <button type="submit" className="btn btn-primary" disabled={adding || capacityFull}>
                  {adding ? "Menambahkan..." : "Tambah Staff"}
                </button>
                {capacityFull && (
                  <p className="small muted" style={{ marginTop: 10 }}>
                    Kapasitas 5 akun aktif sudah penuh.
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
                    <label htmlFor="edit-username">Username</label>
                    <input
                      id="edit-username"
                      value={editUsername}
                      onChange={(e) => setEditUsername(e.target.value.toLowerCase())}
                      autoCapitalize="none"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="edit-password">Reset Kata Sandi (opsional)</label>
                    <div className="password-input-row">
                      <input
                        id="edit-password"
                        type={showEditPassword ? "text" : "password"}
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        placeholder="Kosongkan jika tidak diubah"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        className="btn btn-small password-toggle-btn"
                        onClick={() => setShowEditPassword((v) => !v)}
                      >
                        {showEditPassword ? "Sembunyikan" : "Tampil"}
                      </button>
                    </div>
                    <p className="small muted">Kata sandi tidak pernah ditampilkan. Mengosongkan kolom berarti tidak diubah.</p>
                  </div>
                  {!editing.isMain && (
                    <>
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
                      <div className="field">
                        <label>Hak Akses Staff</label>
                        <PermissionPicker value={editPermissions} onChange={setEditPermissions} disabled={savingEdit} />
                      </div>
                    </>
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

            <Card title="Undang Staff Baru">
              <p className="small muted" style={{ marginBottom: 12 }}>
                Buat kode undangan sekali pakai. Penerima membuka tautan undangan untuk membuat akunnya sendiri
                tanpa membuka pendaftaran publik.
              </p>
              <form onSubmit={submitInvite}>
                <div className="field">
                  <label>Hak Akses untuk Undangan</label>
                  <PermissionPicker
                    value={invitePermissions}
                    onChange={setInvitePermissions}
                    disabled={creatingInvite || capacityFull}
                  />
                </div>
                <div className="field">
                  <label htmlFor="invite-hours">Berlaku (jam)</label>
                  <input
                    id="invite-hours"
                    type="number"
                    min={1}
                    max={168}
                    value={inviteHours}
                    onChange={(e) => setInviteHours(Number(e.target.value) || 72)}
                    disabled={creatingInvite || capacityFull}
                  />
                </div>
                <button type="submit" className="btn btn-primary" disabled={creatingInvite || capacityFull}>
                  {creatingInvite ? "Membuat..." : "Buat Kode Undangan"}
                </button>
              </form>

              {createdInvite && (
                <div className="note" style={{ marginTop: 14 }}>
                  <p className="small" style={{ marginBottom: 6 }}>
                    <strong>Kode undangan (hanya tampil sekali):</strong>
                  </p>
                  <code className="invite-code">{createdInvite.code}</code>
                  <p className="small muted" style={{ marginTop: 6 }}>
                    Berlaku sampai {formatDateTime(createdInvite.expiresAt)}.
                  </p>
                  <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                    <button type="button" className="btn btn-small" onClick={() => void copyInvite()}>
                      {copied ? "Tautan Tersalin" : "Salin Tautan Undangan"}
                    </button>
                    <span className="small muted">Bagikan hanya kepada Staff yang dipercaya.</span>
                  </div>
                </div>
              )}

              {invites.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <p className="small strong">Riwayat undangan</p>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Dibuat</th>
                          <th>Kedaluwarsa</th>
                          <th>Status</th>
                          <th>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invites.slice(0, 8).map((invite) => (
                          <tr key={invite.id}>
                            <td className="small muted">{formatDateTime(invite.createdAt)}</td>
                            <td className="small muted">{formatDateTime(invite.expiresAt)}</td>
                            <td>
                              <span
                                className={`badge ${
                                  invite.status === "active"
                                    ? "badge-ok"
                                    : invite.status === "used"
                                      ? "badge-info"
                                      : "badge-warn"
                                }`}
                              >
                                {invite.status === "active"
                                  ? "Aktif"
                                  : invite.status === "used"
                                    ? "Digunakan"
                                    : invite.status === "revoked"
                                      ? "Dibatalkan"
                                      : "Kedaluwarsa"}
                              </span>
                            </td>
                            <td>
                              {invite.status === "active" ? (
                                <button
                                  type="button"
                                  className="btn btn-small btn-danger"
                                  onClick={() => void handleRevokeInvite(invite)}
                                >
                                  Batalkan
                                </button>
                              ) : (
                                <span className="small muted">-</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </Card>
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
                <h3 id="delete-owner-title">Hapus Akun Staff?</h3>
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
              Anda akan menghapus akses untuk <strong>{deletingTarget.name || deletingTarget.email}</strong> (
              <code>{deletingTarget.email}</code>). Semua sesi login aktif milik akun ini langsung dicabut.
              Produk, transaksi, dan histori bisnis <strong>tidak dihapus</strong>.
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
