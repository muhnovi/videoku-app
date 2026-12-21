"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { Home, Bookmark, UserRound, LogOut, LayoutDashboard } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { createBrowserClient } from "@/lib/supabase/client";
import { HeaderSearch } from "@/components/layout/header-search";

export function Header() {
  const supabase = useMemo(() => createBrowserClient(), []);
  const pathname = usePathname();
  const [authRole, setAuthRole] = useState<"admin" | "user" | null>(null);
  const [authChecked, setAuthChecked] = useState(() => !supabase);

  useEffect(() => {
    if (!supabase) return;

    const client = supabase;
    let cancelled = false;
    async function syncSession(session: Session | null) {
      if (!session) {
        setAuthRole(null);
        setAuthChecked(true);
        return;
      }

      const { data: profile, error } = await client
        .from("profiles")
        .select("role")
        .eq("id", session.user.id)
        .maybeSingle();
      if (cancelled) return;
      setAuthRole(!error && profile?.role === "admin" ? "admin" : "user");
      setAuthChecked(true);
    }

    client.auth.getSession().then(({ data, error }) => {
      if (error) {
        if (!cancelled) setAuthChecked(true);
        return;
      }
      void syncSession(data.session);
    });

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      void syncSession(session);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [supabase]);

  const isLoggedIn = authRole !== null;
  const brandHref = authRole === "admin" ? "/admin/home" : "/";
  const mobileItems = [
    { href: authRole === "admin" ? "/admin/home" : "/", label: "Beranda", icon: Home },
    ...(authRole === "admin"
      ? [
          { href: "/admin", label: "Admin", icon: LayoutDashboard },
          { href: "/profile", label: "Profil", icon: UserRound },
        ]
      : authRole === "user"
        ? [
          { href: "/saved", label: "Tersimpan", icon: Bookmark },
          { href: "/profile", label: "Profil", icon: UserRound },
        ]
        : []),
  ];
  const activeIndex = Math.max(
    mobileItems.findIndex(({ href }) => isHrefActive(href)),
    0,
  );

  function isHrefActive(href: string) {
    if (href === "/") return pathname === "/";
    if (href === "/admin/home") return pathname.startsWith("/admin/home");
    if (href === "/admin") {
      return (
        pathname === "/admin" ||
        pathname.startsWith("/admin/videos") ||
        pathname.startsWith("/admin/folders") ||
        pathname.startsWith("/admin/donations")
      );
    }
    return pathname.startsWith(href);
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      window.alert(`Tidak dapat keluar: ${error.message}`);
      return;
    }
    if (pathname.startsWith("/admin")) {
      window.location.replace("/admin/login");
    }
  }

  return (
    <header className="site-header">
      <Link href={brandHref} className="brand"><span>V</span>videoku</Link>
      <nav>
        {authRole === "admin" ? (
          <>
            <Link href="/admin/home" className={isHrefActive("/admin/home") ? "is-active" : undefined}>Admin Home</Link>
            <Link href="/" className={isHrefActive("/") ? "is-active" : undefined}>Versi Publik</Link>
          </>
        ) : (
          <Link href="/" className={isHrefActive("/") ? "is-active" : undefined}>Beranda</Link>
        )}
      </nav>
      <div className="header-actions">
        <HeaderSearch authRole={authRole} />
        {!authChecked
          ? <span className="auth-action-pending" aria-label="Checking account" />
          : isLoggedIn
            ? <>
                <Link href={authRole === "admin" ? "/admin" : "/profile"} className="login-button">{authRole === "admin" ? "Dasbor admin" : "Profil saya"}</Link>
                <button type="button" className="logout-button" onClick={signOut} aria-label="Keluar" title="Keluar"><LogOut size={18} /></button>
              </>
            : null}
      </div>
      <nav className={`mobile-nav${mobileItems.length === 1 ? " single-item" : ""}`} aria-label="Mobile navigation">
        <span
          className="mobile-nav-indicator"
          aria-hidden="true"
          style={{
            width: `calc((100% - 8px) / ${mobileItems.length})`,
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        />
        {mobileItems.map(({ href, label, icon: Icon }) => {
          const isActive = isHrefActive(href);
          return (
            <Link
              href={href}
              key={href}
              className={isActive ? "active" : ""}
              aria-label={label}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon size={21} />
              <span key={`${href}-${isActive}`}>{label}</span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
