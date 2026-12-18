"use client";
import { useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";

export default function AdminLogin() {
 const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [notice,setNotice]=useState("");
 async function submit(e:React.FormEvent){e.preventDefault();const supabase=createBrowserClient();if(!supabase){setNotice("Supabase is not configured.");return;}const {data,error}=await supabase.auth.signInWithPassword({email,password});if(error){setNotice(error.message);return;}const profile=await supabase.from("profiles").select("role").eq("id",data.user.id).single();if(profile.data?.role!=="admin"){await supabase.auth.signOut();setNotice("This account is not an administrator.");return;}window.location.href="/admin";}
 return <section className="auth-layout"><form className="auth-card" onSubmit={submit}><p className="eyebrow">Secure access</p><h1>Admin login</h1>{notice&&<div className="notice">{notice}</div>}<div className="field"><label>Admin email</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} /></div><div className="field"><label>Password</label><input type="password" required value={password} onChange={e=>setPassword(e.target.value)} /></div><button className="auth-submit">Sign in securely</button></form></section>;
}
