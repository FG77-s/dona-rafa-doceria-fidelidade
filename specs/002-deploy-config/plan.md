---
description: "Plan for Deploy & Supabase config — Dona Rafa loyalty system"
---

# Implementation Plan: Deploy & Supabase Configuration

**Branch**: `002-deploy-config` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

## Summary
Apply migrations to remote Supabase, create admin user, verify all end-to-end flows, and configure automatic Netlify deploy via GitHub.

## Technical Context
- **Supabase project ref**: `bhxopyenvzenwurnyekc` (production, name: Cartao Fidelidade)
- **Supabase CLI**: v3.7.0 installed
- **GitHub repo**: `https://github.com/FG77-s/dona-rafa-doceria-fidelidade.git`
- **Netlify**: connected to GitHub, `netlify.toml` present with `npm ci && npm run build`

## Phased Delivery

### Phase 1: Apply Migrations to Remote Supabase
- [ ] D1-1 Run `supabase db push --remote --yes` against project `bhxopyenvzenwurnyekc`
- [ ] D1-2 Verify `list_active_rewards` RPC exists remotely
- [ ] D1-3 Verify `admin_issue_wallet_pass` RPC exists remotely
- [ ] D1-4 Verify all tables (customers, loyalty_cards, purchases, rewards, redemptions, administrators, audit_log, wallet_passes, loyalty_rules)

### Phase 2: Create Admin User
- [ ] D2-1 Create admin user in Supabase Auth Dashboard (email from `.env` ADMIN_EMAIL)
- [ ] D2-2 Insert admin `id` and `email` into `public.administrators` (role: owner, active: true)
- [ ] D2-3 Verify admin login via frontend `/login` works against real Supabase

### Phase 3: End-to-End Flows Against Real Supabase
- [ ] D3-1 Register a customer against real Supabase
- [ ] D3-2 Admin logs in and registers a purchase via QR
- [ ] D3-3 Verify points accumulation
- [ ] D3-4 Redeem a reward against real Supabase
- [ ] D3-5 Verify `npm run db:validate` still passes (local harness)

### Phase 4: Automatic Netlify Deploy via GitHub
- [ ] D4-1 Commit all changes to `main` branch
- [ ] D4-2 Push `main` to GitHub origin
- [ ] D4-3 Verify Netlify build succeeds (`npm ci && npm run build`)
- [ ] D4-4 Verify site deploys to production URL

## Manual Verification Requirements
- `supabase db push --remote --yes` succeeds
- Admin login works with real Supabase Auth
- Customer registration creates record in remote DB
- Purchase registration via QR works against remote DB
- Reward redemption works against remote DB
- Netlify auto-deploy triggers on push to `main`
