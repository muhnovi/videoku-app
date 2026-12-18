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
   R2_ACCOUNT_ID=
   R2_ACCESS_KEY_ID=
   R2_SECRET_ACCESS_KEY=
   R2_BUCKET_NAME=
   R2_PUBLIC_URL=
   ```

4. Install dependencies and start:

   ```bash
   npm install
   npm run dev
   ```

Never expose `SUPABASE_SERVICE_ROLE_KEY` in browser code. Assign the first administrator through a trusted server process or after verifying the account.

Cloudflare R2 credentials are server-only. Keep the bucket private: uploads use short-lived signed URLs, and playback URLs are signed only after Supabase row-level security allows access. `R2_PUBLIC_URL` is optional and is not used for private video playback.

Configure the R2 bucket CORS policy to allow your app origins and `PUT`, `GET`, `HEAD`, and `DELETE` methods. Allow the `Content-Type` request header and expose `Accept-Ranges`, `Content-Length`, `Content-Range`, and `Content-Type` for browser video playback.
