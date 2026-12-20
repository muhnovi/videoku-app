"use client";

import { useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const supabase = createBrowserClient();
    if (!supabase) {
      setNotice("Supabase is not configured.");
      return;
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setNotice(error.message);
      return;
    }
    const profile = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
    if (profile.data?.role !== "admin") {
      await supabase.auth.signOut();
      setNotice("This account is not an administrator.");
      return;
    }
    window.location.href = "/admin/home";
  }

  return (
    <section className="auth-layout">
      <form className="auth-card" onSubmit={submit}>
        <p className="eyebrow">Secure access</p>
        <h1>Admin login</h1>
        {notice && <div className="notice" role="alert">{notice}</div>}
        <div className="field">
          <label htmlFor="admin-email">Admin email</label>
          <input
            id="admin-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="admin-password">Password</label>
          <input
            id="admin-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        <button className="auth-submit">Sign in securely</button>
      </form>
    </section>
  );
}
