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

## 2026-12-28 — Chave de criptografia RESOLVIDA (Vault) + rótulo do botão
- Erro `chave de criptografia não configurada (app.settings.encryption_key)` no submit do cadastro.
- **Causa raiz**: `private.encryption_key()` lia só o GUC `app.settings.encryption_key`, nunca setado.
  `ALTER DATABASE ... SET app.settings.*` falha em Supabase hospedado: `42501 permission denied to
  set parameter` — GUC com prefixo `app.` é reservado ao superuser, e `postgres` NÃO é superuser.
- **Fix**: migration `20261228000006_encryption_key_via_vault.sql` — chave vive no Supabase Vault
  (`vault.create_secret(k, 'encryption_key', ...)`), lida de `vault.decrypted_secrets`; GUC mantido
  como fallback para dev local. Semeadura idempotente (48 bytes aleatórios, base64url sem padding).
- **Verificado**: `register_customer` via REST → 200, cartão `DR-FQ9Q-RWDB` gerado; registro de teste
  apagado; banco com 0 clientes.
- **Botão**: `RegisterPage.tsx` trocava o label do submit para `'Corrija os campos e tente novamente'`
  quando havia erro — botão de submit não é recado de erro. Agora rótulo fixo
  `'Gerar meu cartão fidelidade'` / `'Criando seu cartão…'`; `hasErrors`+`useMemo` órfãos removidos.
- 10/10 testes, `tsc` limpo, build ok (asset `index-BdfcVXF7.js`), commit `a056306`, já em produção.
- **Gotcha**: `git push` exige token com write — `gh auth setup-git` não basta; usar
  `git push "https://USER:$(gh auth token)@github.com/..."`. CLI da Vercel está sem login, mas o
  push no GitHub dispara o deploy automático (confirmar pelo hash do asset em `proj-dona-rafa.vercel.app`).

## 2026-12-28 — QR universal do balcão + adição automática à Google Wallet
- **Fluxo do cliente**: QR fixo no balcão (`/#/balcao`) -> formulário -> no fim, botão
  "Adicionar à Google Wallet" -> página de save do Google -> cartão no app Wallet.
- `src/pages/CounterPage.tsx` (nova): QR universal (`errorCorrectionLevel: 'H'`), baixa em PNG e SVG
  para impressão. Destino configurável por `VITE_REGISTER_URL` (default
  `https://proj-dona-rafa.vercel.app/`). O QR aponta para o link, NÃO carrega dados — cliente novo
  não tem identificador ainda.
- `RegisterPage.SuccessView`: `useEffect` chama `issueWalletPass({platform:'google'})` no mount,
  guarda `save_url` e expõe botão; máquina de estados `WalletState`
  (`idle|issuing|ready|unavailable`). Fallback: se `unavailable`, mostra o QR pessoal.
- **`issue-card`**: `allowedOrigins(envVar)` aceita `ALLOWED_ORIGINS` ou `WALLET_ORIGINS`.
  Motivo: `origins` do JWT `savetowallet` precisa ser origem WEB — em WebView de APK o Origin é
  `null`/vazio e o save falharia. Ordem: `WALLET_ORIGINS` -> `ALLOWED_ORIGINS` -> domínio canônico.
  Secret `WALLET_ORIGINS` **não setado** ainda (fallback está funcionando).
- **Verificado ponta a ponta**: cadastro 200 (`DR-AQMH-VFVM`) -> issue-card 200 `status=issued`
  -> `save_url` len 1680 -> JWT decodificado: `alg RS256`, `aud google`, `typ savetowallet`,
  `origins [vercel, localhost:5173, localhost:4173]`, objeto `ACTIVE`, barcode QR presente
  -> GET na URL de save retorna 200 (redireciona para login Google = token válido).
- commit `2e299d5`; asset em produção `index-BvggBUym.js`; edge function deployada (70 kB).
- **IMPORTANTE**: dentro do WebView de um APK, `pay.google.com` pode ser bloqueado por
  `shouldOverrideUrlLoading`. Para WebView próprio, abrir em Custom Tab / navegador externo.
  Para Chrome de verdade (QR -> app Chrome) funciona direto.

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
