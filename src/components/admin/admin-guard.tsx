"use client";

import { useEffect, useMemo, useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const [status, setStatus] = useState<"checking" | "allowed" | "denied">("checking");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function verifyAdmin() {
      if (!supabase) {
        setMessage("Supabase is not configured.");
        setStatus("denied");
        return;
      }

      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError && userError.name !== "AuthSessionMissingError") {
        if (!cancelled) {
          setMessage(userError.message);
          setStatus("denied");
        }
        return;
      }
      if (!userData.user) {
        window.location.replace("/admin/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", userData.user.id)
        .single();

      if (cancelled) return;
      if (profileError) {
        setMessage(profileError.message);
        setStatus("denied");
      } else if (profile.role !== "admin") {
        setMessage("This account does not have administrator access.");
        setStatus("denied");
      } else {
        setStatus("allowed");
      }
    }

    void verifyAdmin();
    return () => { cancelled = true; };
  }, [supabase]);

  if (status === "checking") {
    return <section className="page-shell"><p className="eyebrow">Verifying access</p><h1 className="page-title">Admin</h1></section>;
  }
  if (status === "denied") {
    return <section className="page-shell"><div className="notice" role="alert">{message}</div></section>;
  }
  return children;
}
