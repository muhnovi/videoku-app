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
      setNotice("Supabase belum dikonfigurasi.");
      return;
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setNotice("Email atau kata sandi salah.");
      return;
    }
    const profile = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
    if (profile.data?.role !== "admin") {
      await supabase.auth.signOut();
      setNotice("Akun ini bukan akun administrator.");
      return;
    }
    window.location.href = "/admin/home";
  }

  return (
    <section className="auth-layout">
      <form className="auth-card" onSubmit={submit}>
        <p className="eyebrow">Akses aman</p>
        <h1>Masuk admin</h1>
        {notice && <div className="notice" role="alert">{notice}</div>}
        <div className="field">
          <label htmlFor="admin-email">Email admin</label>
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
          <label htmlFor="admin-password">Kata sandi</label>
          <input
            id="admin-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        <button className="auth-submit">Masuk dengan aman</button>
      </form>
    </section>
  );
}
