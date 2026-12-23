---
description: "Task list for Deploy & Supabase config — Dona Rafa loyalty system"
---

# Tasks: Deploy & Supabase Config

**Input**: Design docs from `/specs/002-deploy-config/`
**Prerequisites**: spec.md, plan.md
**Tests**: `npm run db:validate`, `npm run build`, `npm test`

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Apply Migrations to Remote Supabase

- [ ] D1-1 Run `supabase db push --remote --yes` against project `bhxopyenvzenwurnyekc`
- [ ] D1-2 Verify `list_active_rewards` RPC exists remotely
- [ ] D1-3 Verify `admin_issue_wallet_pass` RPC exists remotely
- [ ] D1-4 Verify all tables exist remotely (customers, loyalty_cards, purchases, rewards, redemptions, administrators, audit_log, wallet_passes, loyalty_rules)

## Phase 2: Create Admin User

- [ ] D2-1 Create admin user in Supabase Auth Dashboard (email: ADMIN_EMAIL from `.env`)
- [ ] D2-2 Insert admin `id` and `email` into `public.administrators` (role: owner, active: true)
- [ ] D2-3 Verify admin login via frontend `/login` works against real Supabase

## Phase 3: End-to-End Flows Against Real Supabase

- [ ] D3-1 Register a customer against real Supabase
- [ ] D3-2 Admin logs in and registers a purchase via QR
- [ ] D3-3 Verify points accumulation after purchase
- [ ] D3-4 Redeem a reward against real Supabase
- [ ] D3-5 Verify `npm run db:validate` still passes (local harness)

## Phase 4: Automatic Netlify Deploy via GitHub

- [ ] D4-1 Commit all changes to `main` branch
- [ ] D4-2 Push `main` to GitHub origin
- [ ] D4-3 Verify Netlify build succeeds (`npm ci && npm run build`)
- [ ] D4-4 Verify site deploys to production URL

## Notes
- Execute tasks one at a time; do not skip verification
- No API keys or secrets in code — use `[REDACTED]` or env vars
- Only stop when all 4 tasks are complete
