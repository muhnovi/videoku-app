# Videoku

Glassmorphism video storage and streaming application built with Next.js, TypeScript, Tailwind CSS, and Supabase.

## Setup

1. Create a Supabase project.
2. Run the SQL files in `supabase/migrations/` in filename order in the Supabase SQL Editor.
3. Copy `.env.local.example` to `.env.local` and configure:

   ```text
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_ANON_KEY=
   SUPABASE_SERVICE_ROLE_KEY=
   ADMIN_EMAIL=
   ```

4. Install dependencies and start:

   ```bash
   npm install
   npm run dev
   ```

Never expose `SUPABASE_SERVICE_ROLE_KEY` in browser code. Assign the first administrator through a trusted server process or after verifying the account.
