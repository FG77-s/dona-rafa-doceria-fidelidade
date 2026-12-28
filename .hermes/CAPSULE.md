# CAPSULE — Dona Rafa Doceria

> Estado compacto do projeto. Ler no início de toda sessão ANTES de qualquer histórico.
> Atualizar ao fechar cada bloco de trabalho. Máx ~60 linhas.

## Agora (2026-12-28) — Google Wallet FUNCIONANDO
- Dir: `/home/noxer/proj-dona-rafa` | branch `main` @ `df97b29` (002-deploy-config não mergeada)
- **Wallet destravado**: SA autorizada no Business Console → API responde 200.
  - Issuer `3388000000023274754` · Class `3388000000023274754.dona_rafa_fidelidade` (**reviewStatus: approved**)
  - Merchant `BCR2DN6D6DBOFVRC` (só p/ Google Pay, fora do cartão fidelidade)
  - SA `dona-rafa-wallet@project-a9716c7b-1a0a-4966-859.iam.gserviceaccount.com`
- `issue-card` deployada e **assinando JWT RS256** no servidor (WebCrypto, sem dependência)
  - devolve `payload.saveUrl` = `https://pay.google.com/gp/v/save/<jwt>` pronto para o botão
  - JWT verificado: alg RS256, aud `google`, typ `savetowallet`, origins `["https://donarafadoceria.com.br"]`
  - `loyaltyObject` com `id` prefixado pelo issuer, `classId`, pontos do cliente, QR token
- 4 secrets no Supabase setados (`GOOGLE_WALLET_ISSUER_ID`, `CLASS_ID`, `SA_EMAIL`, `SA_PRIVATE_KEY`)
- `wallet-webhook` também deployada
- Teste ponta a ponta real: cliente+carteira criados, `issue-card` → 200, objeto aceito pela Wallet API

## Migrations novas (resolveram dois bugs estruturais)
- `004_service_role_grants.sql` — a 003 revogava TUDO de anon/authenticated e nunca concedia a
  `service_role`; toda leitura da Edge Function dava `42501 permission denied`. Agora há GRANT +
  default privileges (audit_log segue append-only).
- `005_wallet_issue_card_rpc.sql` — `admin_issue_card()` chama `require_admin()` → `current_actor()`
  (JWT de usuário), então a service_role tomava `acesso negado`. Criada `wallet_issue_card(uuid)`
  idempotente, `SECURITY DEFINER`, sem GRANT para anon/authenticated (só service_role).

## Pendências reais
- Bucket/URL de assets OK; nada pendente de imagem.
- Cartão só aparece para usuários de teste enquanto a classe estiver `UNDER_REVIEW`; já está `approved`.
- `src/lib/wallets.ts::buildGoogleSaveUrl` ainda existe no front mas não é usado — o `saveUrl` agora
  vem da Edge Function; limpar depois (opcional).
- Objetos de teste no Google foram marcados `EXPIRED` (a API não permite DELETE de object).

## Comandos
- validar banco: `npm run db:validate` (24/24 PGlite)
- build/typecheck/test: `npm run build`/`typecheck`/`test`
- dev: `npm run dev`
- logo: `npm run wallet:logo` | diag: `npm run wallet:diag -- --sa google-sa.json --get`
- storage: `npm run wallet:assets`

## Mapa de arquivos-chave
- `supabase/migrations/` — migrations (004 grants, 005 wallet_issue_card)
- `supabase/functions/issue-card/index.ts` — assina JWT e devolve saveUrl
- `scripts/wallet-diag.mjs` — diagnóstico/criação da Loyalty Class via API
- `scripts/make-wallet-logo.py` — recorte radial em blocos (logo transparente)
- `src/lib/wallets.ts` — helpers de payload no front (parcialmente obsoleto)
- `google-sa.json` — credencial da SA (600, gitignored; nunca commitar)
