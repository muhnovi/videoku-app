"use client";

import { useEffect, useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";

export default function ProfilePage() {
  const [email,setEmail]=useState<string|null>(null);
  useEffect(()=>{const supabase=createBrowserClient(); if(!supabase)return; supabase.auth.getUser().then(({data})=>setEmail(data.user?.email??null));},[]);
  async function logout(){const supabase=createBrowserClient(); await supabase?.auth.signOut(); window.location.href="/"; }
  return <section className="page-shell"><p className="eyebrow">Akun</p><h1 className="page-title">Profil</h1>{email?<div className="setup-card"><h3>{email}</h3><p>Halo</p><button className="primary-button" onClick={logout}>Keluar</button></div>:<div className="setup-card"><h3>Masuk untuk melanjutkan</h3><p>Profil, video tersimpan, dan riwayat tontonan memerlukan autentikasi.</p><a className="secondary-button" href="/login">Masuk</a></div>}</section>;
}
