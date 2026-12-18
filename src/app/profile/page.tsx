"use client";

import { useEffect, useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";

export default function ProfilePage() {
  const [email,setEmail]=useState<string|null>(null);
  useEffect(()=>{const supabase=createBrowserClient(); if(!supabase)return; supabase.auth.getUser().then(({data})=>setEmail(data.user?.email??null));},[]);
  async function logout(){const supabase=createBrowserClient(); await supabase?.auth.signOut(); window.location.href="/"; }
  return <section className="page-shell"><p className="eyebrow">Account</p><h1 className="page-title">Profile</h1>{email?<div className="setup-card"><h3>{email}</h3><p>Saved videos and watch history appear here.</p><button className="primary-button" onClick={logout}>Log out</button></div>:<div className="setup-card"><h3>Sign in to continue</h3><p>Your profile, saved videos, and watch history require authentication.</p><a className="secondary-button" href="/login">Sign in</a></div>}</section>;
}
