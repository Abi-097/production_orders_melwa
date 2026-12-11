# Production App

Next.js 16 + Supabase app for the **Master Production Report R06** (Production Order) and the
Slitting Production Order, with user management and read-only or write access per form.

## Setup

1. **Database (one time):** in the Supabase Dashboard, open **SQL Editor**, paste all of
   `supabase/schema.sql` and click **Run**. It is safe to run again.
   This creates the tables, the API functions, and the user **SUPERUSER / 1234**.
2. **Env:** `.env.local` needs:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
3. `npm install`, then `npm run dev` and open http://localhost:3000.

After the first login, change the SUPERUSER password under **Account** (click your username).

## How it works

- **Security:** the app only uses the publishable key. All tables have RLS turned on, with no policies
  and no grants, so nobody can read or write them directly. All access goes through
  `SECURITY DEFINER` Postgres functions (`app_login`, `po_save`, `admin_save_user`, …). Each one checks
  the session token and the user's access to the form. Passwords are bcrypt-hashed (pgcrypto).
  Session tokens live in an httpOnly cookie and expire after 12 hours.
- **Permissions:** a super user has write access everywhere and manages users on the **Users** tab.
  For every other user, each form (`production_order`, `slitting_order`) is set to *No access*,
  *Read-only* or *Write*.
- **Delay departments and explanations** are defined in `src/lib/departments.ts`. Edit that file to
  change the dropdowns.
- Each report is stored in `production_orders`: the key header fields are columns for listing, and
  the full form is in `data` (jsonb).

## Key files

| Path | Purpose |
| --- | --- |
| `supabase/schema.sql` | Tables, security, API functions, seed user |
| `src/components/production-order-form.tsx` | The R06 report form (replica of the paper layout) |
| `src/components/users-manager.tsx` | Super user screen for users and permissions |
| `src/lib/server/db.ts` | Session and Supabase RPC access (server only) |
| `src/lib/server/actions.ts` | Server actions (login, save, delete, user admin) |
| `src/lib/departments.ts` | Department → explanation lists |
