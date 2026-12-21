"use client";

import Link from "next/link";
import { useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  const [fullName,setFullName]=useState(""); const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [confirm,setConfirm]=useState("");
  const [notice,setNotice]=useState(""); const [loading,setLoading]=useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setNotice("");
    if(password!==confirm){setNotice("Passwords do not match.");return;}
    setLoading(true);
    const supabase=createBrowserClient();
    if(!supabase){setNotice("Supabase belum dikonfigurasi. Selesaikan penyiapan .env.local terlebih dahulu.");setLoading(false);return;}
    const {error}=await supabase.auth.signUp({email,password,options:{data:{full_name:fullName}}});
    setNotice(error?.message ?? "Check your email to confirm your account.");
    setLoading(false);
  }
  return <section className="auth-layout"><form className="auth-card" onSubmit={submit}>
    <p className="eyebrow">Join Videoku</p><h1>Create account</h1>{notice && <div className="notice">{notice}</div>}
    <div className="field"><label>Full name</label><input required value={fullName} onChange={e=>setFullName(e.target.value)} /></div>
    <div className="field"><label>Email</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} /></div>
    <div className="field"><label>Password</label><input type="password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} /></div>
    <div className="field"><label>Confirm password</label><input type="password" required value={confirm} onChange={e=>setConfirm(e.target.value)} /></div>
    <button className="auth-submit" disabled={loading}>{loading?"Creating…":"Create account"}</button>
    <div className="auth-meta"><Link href="/login">Already have an account?</Link></div>
  </form></section>;
}
