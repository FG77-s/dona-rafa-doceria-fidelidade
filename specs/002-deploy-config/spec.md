---
description: "Spec for Deploy & Supabase config — Dona Rafa loyalty system"
---

# Feature Specification: Deploy & Supabase Configuration

**Feature Branch**: `002-deploy-config`

**Created**: 2026-12-23

**Status**: Draft

**Input**: User request — apply migrations to real Supabase, create admin user, test all flows end-to-end, and set up automatic Netlify deploy via GitHub.

## User Scenarios & Testing *(mandatory)*

### Scenario A — Database migrations applied to real Supabase (Priority: P1)

**Given** the local migrations are correct (001-005)
**When** `supabase db push --remote --yes` runs against the remote Supabase project `bhxopyenvzenwurnyekc`
**Then** all tables, RLS policies, triggers, and RPCs exist remotely, including `list_active_rewards` and `admin_issue_wallet_pass`

**Independent Test**: Query remote Supabase and confirm `list_active_rewards()` returns data

### Scenario B — Admin user created in Supabase Auth + administrators table (Priority: P1)

**Given** `.env` has ADMIN_EMAIL and ADMIN_PASSWORD
**When** admin user is created in Supabase Auth Dashboard and inserted into `public.administrators`
**Then** admin can log in via frontend `/login` and access `/admin`

**Independent Test**: Login with admin email/password, verify access to admin panel

### Scenario C — End-to-end flows against real Supabase (Priority: P1)

**Given** migrations applied and admin configured
**When** customer registers, admin scans QR and registers purchase, customer redeems reward
**Then** all operations succeed against remote Supabase

**Independent Test**: Register customer → admin purchase → customer reward redemption, all against remote DB

### Scenario D — Automatic Netlify deploy via GitHub (Priority: P1)

**Given** Netlify connected to GitHub repo `FG77-s/dona-rafa-doceria-fidelidade`
**When** code is pushed to `main` branch
**Then** Netlify triggers build (`npm ci && npm run build`) and deploys to production URL

**Independent Test**: Push to main, verify Netlify deploy succeeds

## Requirements

### Functional Requirements
1. RF-D1: Migrations 001-005 applied to remote Supabase project `bhxopyenvzenwurnyekc`
2. RF-D2: Admin user created in Supabase Auth and linked in `public.administrators`
3. RF-D3: Customer registration works against real Supabase
4. RF-D4: Admin login works against real Supabase
5. RF-D5: Purchase registration via QR works against real Supabase
6. RF-D6: Reward redemption works against real Supabase
7. RF-D7: Netlify auto-deploy triggered on push to `main`

### Non-Functional Requirements
- NFR-D1: No API keys or secrets in code — use `[REDACTED]` or env vars
- NFR-D2: Build must succeed before deploy (`npm ci && npm run build`)
- NFR-D3: All tests pass locally before remote verification

## Out of Scope
- Wallet card issuance (feature 002, future)
- Delivery integration
- Payments
