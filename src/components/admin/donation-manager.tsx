"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Eye, EyeOff, X } from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";
import {
  isMissingDonationWalletsRelation,
  NETWORK_PRESETS,
  shortenWalletAddress,
  validateWalletInput,
  type DonationWallet,
} from "@/lib/donation-wallets";

export function DonationManager() {
  const supabase = useMemo(() => createBrowserClient(), []);
  const cancelDeleteButtonRef = useRef<HTMLButtonElement>(null);
  const editLabelInputRef = useRef<HTMLInputElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [wallets, setWallets] = useState<DonationWallet[]>([]);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [loading, setLoading] = useState(true);

  // Create form state
  const [label, setLabel] = useState("");
  const [network, setNetwork] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState("0");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // List feedback
  const [listNotice, setListNotice] = useState("");
  const [listError, setListError] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Edit modal state
  const [editingWallet, setEditingWallet] = useState<DonationWallet | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editNetwork, setEditNetwork] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editIsActive, setEditIsActive] = useState(true);
  const [editSortOrder, setEditSortOrder] = useState("0");
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState("");

  // Delete modal state
  const [deletingWallet, setDeletingWallet] = useState<DonationWallet | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const fetchWallets = useCallback(async () => {
    if (!supabase) return { data: null, error: null, missing: false };
    const { data, error: queryError } = await supabase
      .from("donation_wallets")
      .select("id,label,network,address,note,is_active,sort_order,created_at")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (isMissingDonationWalletsRelation(queryError)) {
      return { data: [] as DonationWallet[], error: null, missing: true };
    }
    return {
      data: (data ?? []) as DonationWallet[],
      error: queryError,
      missing: false,
    };
  }, [supabase]);

  const refreshWallets = useCallback(async () => {
    const result = await fetchWallets();
    if (result.error) {
      setListError(result.error.message);
    } else {
      setListError("");
      setMigrationMissing(result.missing);
      setWallets(result.data ?? []);
    }
    setLoading(false);
  }, [fetchWallets]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const result = await fetchWallets();
      if (cancelled) return;
      if (result.error) setListError(result.error.message);
      else {
        setListError("");
        setMigrationMissing(result.missing);
        setWallets(result.data ?? []);
      }
      setLoading(false);
    }
    void load();
    return () => { cancelled = true; };
  }, [fetchWallets]);

  const closeEditModal = useCallback(() => {
    if (editBusy) return;
    setEditingWallet(null);
    setEditError("");
    lastTriggerRef.current?.focus();
  }, [editBusy]);

  const closeDeleteModal = useCallback(() => {
    if (deleteBusy) return;
    setDeletingWallet(null);
    setDeleteError("");
    lastTriggerRef.current?.focus();
  }, [deleteBusy]);

  useEffect(() => {
    if (!editingWallet) return;
    editLabelInputRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeEditModal();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeEditModal, editingWallet]);

  useEffect(() => {
    if (!deletingWallet) return;
    cancelDeleteButtonRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeDeleteModal();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeDeleteModal, deletingWallet]);

  async function handleCopy(wallet: DonationWallet) {
    try {
      await navigator.clipboard.writeText(wallet.address);
      setCopiedId(wallet.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === wallet.id ? null : current));
      }, 1800);
    } catch {
      setListError("Gagal menyalin alamat wallet. Salin secara manual.");
    }
  }

  async function submitCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");
    if (!supabase) { setError("Supabase is not configured."); return; }
    if (migrationMissing) {
      setError("Jalankan migrasi supabase/migrations/006_donation_wallets_and_views.sql di Supabase terlebih dahulu.");
      return;
    }

    const validationError = validateWalletInput({ label, network, address, note });
    if (validationError) {
      setError(validationError);
      return;
    }

    const parsedOrder = Number.parseInt(sortOrder, 10);
    setBusy(true);
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) throw new Error("Masuk sebagai administrator terlebih dahulu.");

      const { error: insertError } = await supabase.from("donation_wallets").insert({
        label: label.trim(),
        network: network.trim(),
        address: address.trim(),
        note: note.trim() || null,
        is_active: isActive,
        sort_order: Number.isFinite(parsedOrder) ? parsedOrder : 0,
        created_by: userData.user.id,
      });
      if (insertError) throw insertError;

      setLabel("");
      setNetwork("");
      setAddress("");
      setNote("");
      setIsActive(true);
      setSortOrder(String(wallets.length + 1));
      setNotice("Alamat wallet donasi berhasil ditambahkan.");
      await refreshWallets();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal menambahkan alamat wallet.");
    } finally {
      setBusy(false);
    }
  }

  function openEditModal(wallet: DonationWallet, trigger: HTMLButtonElement) {
    lastTriggerRef.current = trigger;
    setEditingWallet(wallet);
    setEditLabel(wallet.label);
    setEditNetwork(wallet.network);
    setEditAddress(wallet.address);
    setEditNote(wallet.note ?? "");
    setEditIsActive(wallet.is_active);
    setEditSortOrder(String(wallet.sort_order));
    setEditError("");
    setListError("");
    setListNotice("");
  }

  async function submitEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingWallet || !supabase) return;
    setEditError("");

    const validationError = validateWalletInput({
      label: editLabel,
      network: editNetwork,
      address: editAddress,
      note: editNote,
    });
    if (validationError) {
      setEditError(validationError);
      return;
    }

    const parsedOrder = Number.parseInt(editSortOrder, 10);
    setEditBusy(true);
    try {
      const { error: updateError } = await supabase
        .from("donation_wallets")
        .update({
          label: editLabel.trim(),
          network: editNetwork.trim(),
          address: editAddress.trim(),
          note: editNote.trim() || null,
          is_active: editIsActive,
          sort_order: Number.isFinite(parsedOrder) ? parsedOrder : 0,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingWallet.id)
        .select("id")
        .single();
      if (updateError) throw updateError;

      const updatedName = editLabel.trim();
      setEditingWallet(null);
      await refreshWallets();
      setListNotice(`Wallet "${updatedName}" berhasil diperbarui.`);
      lastTriggerRef.current?.focus();
    } catch (cause) {
      setEditError(cause instanceof Error ? cause.message : "Gagal memperbarui wallet.");
    } finally {
      setEditBusy(false);
    }
  }

  function openDeleteModal(wallet: DonationWallet, trigger: HTMLButtonElement) {
    lastTriggerRef.current = trigger;
    setDeletingWallet(wallet);
    setDeleteError("");
    setListError("");
    setListNotice("");
  }

  async function confirmDeleteWallet() {
    if (!deletingWallet || deleteBusy || !supabase) return;
    setDeleteError("");
    setDeleteBusy(true);
    try {
      const { error: deleteErr } = await supabase
        .from("donation_wallets")
        .delete()
        .eq("id", deletingWallet.id);
      if (deleteErr) {
        setDeleteError(deleteErr.message);
        return;
      }

      const removedLabel = deletingWallet.label;
      setDeletingWallet(null);
      await refreshWallets();
      setListNotice(`Wallet "${removedLabel}" berhasil dihapus.`);
      lastTriggerRef.current?.focus();
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Wallet gagal dihapus.");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="admin-workspace">
      <form className="setup-card admin-form" onSubmit={submitCreate}>
        <p className="eyebrow">Donasi baru</p>
        <h2>Tambah wallet</h2>
        {error && <div className="notice" role="alert">{error}</div>}
        {notice && <div className="notice success" role="status">{notice}</div>}

        <div className="field">
          <label>Preset cepat</label>
          <div className="wallet-preset-row">
            {NETWORK_PRESETS.map((preset) => (
              <button
                key={`${preset.label}-${preset.network}`}
                type="button"
                className="video-admin-action"
                onClick={() => {
                  setLabel(preset.label);
                  setNetwork(preset.network);
                }}
              >
                {preset.label} · {preset.network}
              </button>
            ))}
          </div>
        </div>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="wallet-label">Nama / aset</label>
            <input
              id="wallet-label"
              required
              maxLength={60}
              placeholder="Bitcoin, Ethereum, USDT…"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="wallet-network">Jaringan (network)</label>
            <input
              id="wallet-network"
              required
              maxLength={40}
              placeholder="BTC, ERC-20, SOL, TRC-20…"
              value={network}
              onChange={(event) => setNetwork(event.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="wallet-address">Alamat wallet</label>
          <input
            id="wallet-address"
            required
            maxLength={160}
            spellCheck={false}
            autoComplete="off"
            placeholder="0x… / bc1… / alamat wallet"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
        </div>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="wallet-note">Catatan (opsional)</label>
            <input
              id="wallet-note"
              maxLength={240}
              placeholder="Pastikan jaringan sesuai sebelum transfer"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="wallet-order">Urutan tampil</label>
            <input
              id="wallet-order"
              type="number"
              min={0}
              max={999}
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
            />
          </div>
        </div>

        <label className="check-field">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
          />
          Tampilkan di halaman Home pengunjung
        </label>

        <button className="auth-submit" disabled={busy || migrationMissing}>
          {busy ? "Menyimpan wallet…" : "Simpan wallet"}
        </button>
      </form>

      <section className="admin-list">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Daftar wallet</p>
            <h2>Alamat donasi</h2>
          </div>
        </div>

        {migrationMissing && (
          <div className="notice" role="status">
            Tabel <code>donation_wallets</code> belum ada di database. Jalankan migrasi{" "}
            <code>supabase/migrations/006_donation_wallets_and_views.sql</code> di Supabase SQL Editor untuk mengaktifkan fitur donasi crypto dan view counter.
          </div>
        )}
        {listError && <div className="notice" role="alert">{listError}</div>}
        {listNotice && <div className="notice success" role="status">{listNotice}</div>}

        {loading ? (
          <div className="empty-state"><p>Memuat daftar wallet…</p></div>
        ) : wallets.length === 0 ? (
          <div className="empty-state">
            <p>Belum ada alamat wallet donasi. Tambahkan wallet pertama di form sebelah kiri.</p>
          </div>
        ) : (
          wallets.map((wallet) => (
            <article className="admin-list-row admin-folder-row" key={wallet.id}>
              <div className="admin-wallet-info">
                <div className="admin-wallet-heading">
                  <h3>{wallet.label}</h3>
                  <span className="status-pill admin-inline-pill wallet-net-pill">{wallet.network}</span>
                </div>
                <p className="admin-wallet-address" title={wallet.address}>
                  {shortenWalletAddress(wallet.address)}
                </p>
                {wallet.note && <p className="admin-wallet-note">{wallet.note}</p>}
              </div>
              <div className="admin-row-actions">
                <span className={`status-pill admin-inline-pill ${wallet.is_active ? "published" : "draft"}`}>
                  {wallet.is_active ? <Eye size={11} aria-hidden="true" /> : <EyeOff size={11} aria-hidden="true" />}
                  {wallet.is_active ? "Aktif" : "Disembunyikan"}
                </span>
                <button
                  type="button"
                  className="video-admin-action"
                  onClick={() => void handleCopy(wallet)}
                  aria-label={`Salin alamat ${wallet.label}`}
                >
                  {copiedId === wallet.id ? (
                    <>
                      <Check size={12} aria-hidden="true" /> Tersalin
                    </>
                  ) : (
                    <>
                      <Copy size={12} aria-hidden="true" /> Salin
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="video-admin-action"
                  onClick={(event) => openEditModal(wallet, event.currentTarget)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="video-admin-action danger"
                  onClick={(event) => openDeleteModal(wallet, event.currentTarget)}
                >
                  Delete
                </button>
              </div>
            </article>
          ))
        )}
      </section>

      {editingWallet && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEditModal();
          }}
        >
          <div
            className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-wallet-modal-title"
          >
            <div className="admin-modal-header">
              <div>
                <p className="eyebrow">Edit donasi</p>
                <h2 id="edit-wallet-modal-title">Edit wallet</h2>
              </div>
              <button
                type="button"
                className="admin-modal-close"
                onClick={closeEditModal}
                disabled={editBusy}
                aria-label="Tutup modal edit wallet"
              >
                <X size={18} />
              </button>
            </div>

            <form className="admin-modal-form" onSubmit={submitEdit}>
              {editError && <div className="notice" role="alert">{editError}</div>}
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="edit-wallet-label">Nama / aset</label>
                  <input
                    ref={editLabelInputRef}
                    id="edit-wallet-label"
                    required
                    maxLength={60}
                    value={editLabel}
                    onChange={(event) => setEditLabel(event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-wallet-network">Jaringan</label>
                  <input
                    id="edit-wallet-network"
                    required
                    maxLength={40}
                    value={editNetwork}
                    onChange={(event) => setEditNetwork(event.target.value)}
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="edit-wallet-address">Alamat wallet</label>
                <input
                  id="edit-wallet-address"
                  required
                  maxLength={160}
                  spellCheck={false}
                  autoComplete="off"
                  value={editAddress}
                  onChange={(event) => setEditAddress(event.target.value)}
                />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="edit-wallet-note">Catatan (opsional)</label>
                  <input
                    id="edit-wallet-note"
                    maxLength={240}
                    value={editNote}
                    onChange={(event) => setEditNote(event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-wallet-order">Urutan tampil</label>
                  <input
                    id="edit-wallet-order"
                    type="number"
                    min={0}
                    max={999}
                    value={editSortOrder}
                    onChange={(event) => setEditSortOrder(event.target.value)}
                  />
                </div>
              </div>
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={editIsActive}
                  onChange={(event) => setEditIsActive(event.target.checked)}
                />
                Tampilkan di halaman Home pengunjung
              </label>
              <div className="admin-modal-actions">
                <button type="button" className="secondary-button" onClick={closeEditModal} disabled={editBusy}>
                  Batal
                </button>
                <button type="submit" className="primary-button" disabled={editBusy}>
                  {editBusy ? "Menyimpan…" : "Simpan perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingWallet && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDeleteModal();
          }}
        >
          <div
            className="admin-modal admin-modal-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-wallet-modal-title"
            aria-describedby="delete-wallet-modal-description"
          >
            <p className="eyebrow">Konfirmasi</p>
            <h2 id="delete-wallet-modal-title">Hapus wallet?</h2>
            <p id="delete-wallet-modal-description" className="admin-modal-copy">
              Alamat wallet <strong>&ldquo;{deletingWallet.label} ({deletingWallet.network})&rdquo;</strong> akan
              dihapus permanen dari daftar donasi. Tindakan ini tidak bisa dibatalkan.
            </p>
            {deleteError && <div className="notice" role="alert">{deleteError}</div>}
            <div className="admin-modal-actions">
              <button
                ref={cancelDeleteButtonRef}
                type="button"
                className="secondary-button"
                onClick={closeDeleteModal}
                disabled={deleteBusy}
              >
                Batal
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={() => void confirmDeleteWallet()}
                disabled={deleteBusy}
              >
                {deleteBusy ? "Menghapus…" : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
