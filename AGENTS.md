# Fredna Dental Systems — Supabase Account Isolation Rules

## Strict Supabase Project Boundary

Every database, authentication, storage, edge function, migration, debugging, and MCP operation in this workspace MUST be strictly isolated to the **Fredna Dental Systems** Supabase project:

- **Allowed Project Ref:** `thmdfhzcnzjgqqkvzmxb`
- **Allowed Supabase URL:** `https://thmdfhzcnzjgqqkvzmxb.supabase.co`
- **Allowed MCP Server:** `supabase-fredna-dental` **only** (must point to `project_ref=thmdfhzcnzjgqqkvzmxb`).
- **Source of Credentials:** `.env` at the repository root (never hardcode keys or URLs in source files or commit `.env`).

## Forbidden Actions

- **NEVER** call tools from `supabase` (generic alias), `supabase-saree-ecommerce` (`redrcbdmoxfamzkqamrg`), `supabase-madhav-dairy` (`jtzaqitwhvkanrrcnvww`), or any other Supabase MCP server / project / account from this workspace.
- **NEVER** use the `supabase-fredna-dental` MCP server if its active configuration is not scoped to `project_ref=thmdfhzcnzjgqqkvzmxb` — verify the project URL first via `get_project_url` before running any schema change, migration, or SQL mutation.
- **NEVER** expose server-only credentials (`SUPABASE_SECRET_KEY`, `Database`) in frontend/client code (`src/`), Vite `VITE_*` variables, logs, or commits. Client-side code may only read `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
- **NEVER** commit `.env` or print secret keys/passwords in outputs or documentation.

## Required Credentials Mapping (`.env`)

- **Browser / Vite client:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
- **Server / scripts / migrations:** `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWKS_URL`, `Database`
- Note: If the Postgres password in `Database` contains `@`, URL-encode it as `%40` when passing it to standard URI parsers or CLI tools.
