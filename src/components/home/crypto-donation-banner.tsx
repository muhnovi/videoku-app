"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { Check, Copy } from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";
import {
  isMissingDonationWalletsRelation,
  type PublicDonationWallet,
} from "@/lib/donation-wallets";

export function CryptoDonationBanner() {
  const supabase = useMemo(() => createBrowserClient(), []);
  const [wallets, setWallets] = useState<PublicDonationWallet[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!supabase) {
        setLoaded(true);
        return;
      }
      const { data, error } = await supabase
        .from("public_donation_wallets")
        .select("id,label,network,address,note,sort_order")
        .order("sort_order", { ascending: true });

      if (cancelled) return;
      if (!error && !isMissingDonationWalletsRelation(error) && data?.length) {
        const list = data as PublicDonationWallet[];
        setWallets(list);
        setSelectedId(list[0].id);
      }
      setLoaded(true);
    }
    void load();
    return () => { cancelled = true; };
  }, [supabase]);

  if (!loaded || wallets.length === 0) return null;

  const activeWallet = wallets.find((w) => w.id === selectedId) ?? wallets[0];
  const isCopied = copiedId === activeWallet.id;

  async function handleCopy() {
    setCopyError("");
    try {
      await navigator.clipboard.writeText(activeWallet.address);
      setCopiedId(activeWallet.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === activeWallet.id ? null : current));
      }, 2200);
    } catch {
      setCopyError("Tidak bisa menyalin otomatis. Silakan blok dan salin alamat secara manual.");
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <motion.section
        className="crypto-donate-section"
        aria-labelledby="crypto-donate-title"
        initial={{ opacity: 0, y: 22 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="crypto-donate-border-glow" aria-hidden="true" />
        <div className="crypto-donate-card">
          <div className="crypto-donate-orb crypto-donate-orb-gold" aria-hidden="true" />
          <div className="crypto-donate-orb crypto-donate-orb-emerald" aria-hidden="true" />

          <div className="crypto-donate-content">
            <div className="crypto-donate-header">
              <div className="crypto-donate-heading-copy">
                <p className="crypto-donate-eyebrow">
                  Support Creator · Crypto
                </p>
                <h2 id="crypto-donate-title">Dukung karya video ini</h2>
                <p className="crypto-donate-lead">
                  Apabila konten animasi di sini bermanfaat, kamu bisa mengirim dukungan melalui wallet crypto di bawah.
                </p>
              </div>
            </div>

            {wallets.length > 1 && (
              <div
                className="crypto-donate-tabs"
                role="tablist"
                aria-label="Pilih jaringan wallet donasi"
              >
                {wallets.map((wallet) => {
                  const selected = wallet.id === activeWallet.id;
                  return (
                    <button
                      key={wallet.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      className={`crypto-donate-tab${selected ? " is-active" : ""}`}
                      onClick={() => {
                        setSelectedId(wallet.id);
                        setCopyError("");
                      }}
                    >
                      {selected && (
                        <motion.span
                          layoutId="crypto-donate-active-pill"
                          className="crypto-donate-tab-pill"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        />
                      )}
                      <span className="crypto-donate-tab-label">{wallet.label}</span>
                      <span className="crypto-donate-tab-net">{wallet.network}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={activeWallet.id}
                className="crypto-donate-panel"
                initial={{ opacity: 0, y: 10, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.99 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="crypto-donate-panel-top">
                  <div className="crypto-donate-asset">
                    <strong>{activeWallet.label}</strong>
                    <span className="crypto-donate-network-tag">{activeWallet.network}</span>
                  </div>
                </div>

                <div className="crypto-donate-address-box">
                  <code className="crypto-donate-address">{activeWallet.address}</code>
                  <motion.button
                    type="button"
                    className={`crypto-donate-copy-btn${isCopied ? " is-copied" : ""}`}
                    onClick={() => void handleCopy()}
                    whileTap={{ scale: 0.96 }}
                    aria-label={`Salin alamat ${activeWallet.label} ${activeWallet.network}`}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      {isCopied ? (
                        <motion.span
                          key="copied"
                          className="crypto-donate-copy-inner"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.16 }}
                        >
                          <Check size={14} aria-hidden="true" />
                          Tersalin
                        </motion.span>
                      ) : (
                        <motion.span
                          key="copy"
                          className="crypto-donate-copy-inner"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.16 }}
                        >
                          <Copy size={14} aria-hidden="true" />
                          Salin
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                </div>

                {activeWallet.note && (
                  <p className="crypto-donate-note">{activeWallet.note}</p>
                )}
                {copyError && (
                  <p className="crypto-donate-error" role="alert">{copyError}</p>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </motion.section>
    </MotionConfig>
  );
}
