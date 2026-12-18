export default function SetupPage() {
  return (
    <section className="page-shell">
      <p className="eyebrow">Configuration</p>
      <h1 className="page-title">Connect Supabase</h1>
      <div className="setup-card">
        <ol>
          <li>Create a Supabase project.</li>
          <li>Run every SQL file in <code>supabase/migrations/</code> in filename order in the SQL Editor.</li>
          <li>Copy <code>.env.local.example</code> to <code>.env.local</code>.</li>
          <li>Add the project URL, anon key, service role key, and admin email.</li>
          <li>Restart the Next.js development server.</li>
        </ol>
      </div>
    </section>
  );
}
