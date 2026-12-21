export type DonationWallet = {
  id: string;
  label: string;
  network: string;
  address: string;
  note: string | null;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
};

export type PublicDonationWallet = {
  id: string;
  label: string;
  network: string;
  address: string;
  note: string | null;
  sort_order: number;
};

export const NETWORK_PRESETS = [
  { label: "Bitcoin", network: "BTC" },
  { label: "Ethereum", network: "ERC-20" },
  { label: "Solana", network: "SOL" },
  { label: "USDT (TRC-20)", network: "TRC-20" },
  { label: "USDT (BEP-20)", network: "BEP-20" },
  { label: "Base", network: "Base" },
] as const;

export function validateWalletInput(input: {
  label: string;
  network: string;
  address: string;
  note?: string;
}): string | null {
  const label = input.label.trim();
  const network = input.network.trim();
  const address = input.address.trim();
  const note = (input.note ?? "").trim();

  if (!label || label.length > 60) {
    return "Nama/label wallet wajib diisi (maks 60 karakter).";
  }
  if (!network || network.length > 40) {
    return "Jaringan/network wajib diisi (maks 40 karakter).";
  }
  if (address.length < 16 || address.length > 160) {
    return "Alamat wallet harus 16 sampai 160 karakter.";
  }
  if (/\s/.test(address) || /[^\x21-\x7e]/.test(address)) {
    return "Alamat wallet tidak boleh mengandung spasi atau karakter tidak valid.";
  }
  if (note.length > 240) {
    return "Catatan maksimal 240 karakter.";
  }
  return null;
}

export function shortenWalletAddress(address: string): string {
  const trimmed = address.trim();
  if (trimmed.length <= 18) return trimmed;
  return `${trimmed.slice(0, 8)}...${trimmed.slice(-6)}`;
}

export function isMissingDonationWalletsRelation(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  return Boolean(error.message && /donation_wallets|public_donation_wallets/i.test(error.message));
}
