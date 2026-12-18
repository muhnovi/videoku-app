import Link from "next/link";

export function SetupNotice() {
  return (
    <div className="setup-card">
      <p className="eyebrow">Supabase setup required</p>
      <h3>Connect your video library</h3>
      <p>Add your Supabase URL and anonymous key to load published folders and videos from your database.</p>
      <Link href="/setup" className="secondary-button">View setup guide</Link>
    </div>
  );
}
