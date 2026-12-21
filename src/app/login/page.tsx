"use client";

import Link from "next/link";
import { useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [notice,setNotice]=useState("");
  const [loading,setLoading]=useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setNotice("");
    const supabase=createBrowserClient();
    if (!supabase) { setNotice("Supabase belum dikonfigurasi. Selesaikan penyiapan .env.local terlebih dahulu."); setLoading(false); return; }
    const { error }=await supabase.auth.signInWithPassword({email,password});
    if (error) setNotice(error.message);
    else window.location.href="/profile";
    setLoading(false);
  }
  return <section className="auth-layout"><form className="auth-card" onSubmit={submit}>
    <p className="eyebrow">Welcome back</p><h1>Sign in</h1>
    {notice && <div className="notice">{notice}</div>}
    <div className="field"><label>Email</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" /></div>
    <div className="field"><label>Password</label><input type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••" /></div>
    <button className="auth-submit" disabled={loading}>{loading?"Signing in…":"Sign in"}</button>
    <div className="auth-meta"><Link href="/register">Create account</Link></div>
  </form></section>;
}
