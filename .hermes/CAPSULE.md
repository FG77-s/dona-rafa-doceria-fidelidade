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

## 2026-12-28 (2) — Cartão formato pagamento + 5 selos fatia de bolo
- **Formato de cartão de pagamento**: `.pay-card` com `aspect-ratio: 1.586/1`
  (ISO/IEC 7810 ID-1, igual cartão de crédito), chip dourado, número, titular e pontos.
  Substituiu o `.loyalty-card` pequeno no `SuccessView`. Constante em `src/styles.css`.
- **Selos em fatia de bolo**: `public/wallet/stamp-{filled,empty}-{64,128,256}.png`
  gerados com PIL (paleta do cartão: corpo `#7B3F1D`, crosta `#E0A458`, recheio `#D96C8A`,
  cereja `#AA283E`). Composição: arco superior + crosta em faixa + recheio rosa + cereja
  com sombra de contato (GaussianBlur). Vazado = preenchimento 13% + contorno branco 3%.
- **Componente** `src/components/StampStrip.tsx` — reutilizado no cadastro e no admin.
- **Migration 007** `20261228000007_card_stamps.sql`:
  `loyalty_cards.stamps` (0..4, CHECK `stamps < 5`), `cycles_completed`, `last_stamp_at`;
  RPC `wallet_stamp_card(uuid)` avança o selo e **fecha o ciclo no 5º** (volta a 0,
  incrementa `cycles_completed`); RPC `wallet_card_state(uuid)`. Ambas `service_role` only.
- **Migration 008** `register_customer` agora devolve `customer_name`, `stamps`,
  `stamps_required` (contrato só ADITIVO, retrocompatível).
- **Edge Function `stamp-card`** (nova): exige JWT de admin (`rpc('is_admin')`),
  chama `wallet_stamp_card`, obtém OAuth token da service account
  (`urn:ietf:params:oauth:grant-type:jwt-bearer`), faz **PATCH** em
  `loyaltyObject/<issuer>.loyalty-object-<card_id>?updateMask=...` com os 5
  `imageModulesData` + `loyaltyPoints` + `barcode`. 404 = cartão ainda não
  salvo na Wallet (não é erro).
- **`issue-card`**: `buildGooglePayload(..., stamps, cyclesCompleted)` monta
  `loyaltyPoints {label:'Selos', balance:'N/5'}`, 4 `textModulesData`
  (titular/cartão/selos/pontos), 5 `imageModulesData` (selos), QR do cartão
  embaixo. Consulta `customers(..., loyalty_cards(stamps, cycles_completed))` num só round-trip.
- **AdminPage**: após `registerPurchase` chama `stampCard({qrToken})`; card de
  resultado mostra `StampStrip` + estado da Wallet; `cycle_closed` → "Ciclo completo!
  Entregue o prêmio".
- **PITFALL CRÍTICO**: o Google valida a URL das `imageModulesData` na hora do
  CREATE/PATCH. Se o PNG ainda não estiver publicado, retorna
  `400 Could not load image. Invalid image URL`. Os selos só passaram a valer
  depois do deploy da Vercel. **Publicar os assets antes de emitir cartão.**
- **PITFALL**: SPA da Vercel devolve `index.html` (200) em `/wallet/*.png` inexistente —
  checar `content-type: image/png`, não o status.
- **Verificado em produção**: cadastro devolve `stamps:0`; objeto criado no Google
  com 5 selos (`2/5`); PATCH `2/5` → `3/5` **200**; GET de volta confirmou
  `stamp-1..3 = filled`, `stamp-4..5 = empty`. Ciclo testado: 5ª marcação →
  `cycle_closed: true`, `stamps: 0`, `cycles_completed: 1`.
- commit `c611e93`; asset `index-CLb7XyAl.js`; `issue-card` 71 kB, `stamp-card` 69 kB.
- Clientes "Ryan B" (DR-DU5D-EYGY) e "Marina Alves" (DR-27WC-M4KA) **apagados a pedido do usuário** (eram testes dele). FK de `loyalty_cards`/`purchases`/`redemptions` → `customers` é `ON DELETE RESTRICT`; a ordem de exclusão é cartões → customers. Base ficou vazia, sem órfãos.

## Pendências reais
- Bucket/URL de assets OK; nada pendente de imagem.
- Cartão só aparece para usuários de teste enquanto a classe estiver `UNDER_REVIEW`; já está `approved`.
- `src/lib/wallets.ts::buildGoogleSaveUrl` ainda existe no front mas não é usado — o `saveUrl` agora
  vem da Edge Function; limpar depois (opcional).
- **API `loyaltyobject` NÃO tem método `delete`** — só `get`, `insert`, `patch`, `update`,
  `list`, `addmessage`, `modifylinkedofferobjects` (confirmado no discovery `?version=v1`).
  `DELETE /loyaltyObject/{id}` devolve **HTML 404** do Google (não JSON de erro).
  Para "remover" um objeto: `PATCH {"state":"INACTIVE"}`. (Antes anotado como `EXPIRED`.)

## 2026-12-29 — 003 premium VALIDADO na Google Wallet real
- Branch `003-premium-ux` @ **`70bacfd`**, push `003-premium-ux:main` exit 0 → Vercel publicou.
- **6 faixas em produção, verificadas por HTTPS real** (`content-type: image/png`, tamanho igual ao local):
  `/wallet/stampring-{0..5}-1032x812.png` → 117900 / 126897 / 135104 / 140550 / 142869 / 150943 bytes.
- Functions ACTIVE: `issue-card` **v12**, `stamp-card` **v2** (`updated_at` idêntico = deploy duplo ok).
  Código publicado usa `heroImage` (linha 169); as 2 menções restantes a `imageModulesData` são comentário.
- **Objeto real criado e lido do Google** (`loyaltyObject` do cartão de QA):
  `POST` → 200 · `GET` → 200 state `active` · `heroImage.uri` = `stampring-0-…` · `loyaltyPoints` `0/5`.
- **PATCH do selo verificado**: 0→`stampring-3` (`3/5`) →`stampring-5` (`5/5`), ambos 200 e relidos.
- Faixas conferidas por visão: 5 preenchidas / 5 vazias, sem corte nas pontas.
- Objeto de QA marcado `INACTIVE`; cartão `DR-V9PM-YSRN` + cliente apagados (`count = 0`).

## 2026-12-29 — botão do cartão na Wallet abre a versão web real (`/c/<token>`)

Problema: o botão dentro do cartão na Google Wallet não abria a página web do cartão.
Causa raiz dupla: (1) URL era `/#/c/<token>` — fragmento de hash se perde quando o app
da Wallet entrega o link ao navegador; (2) `src/lib/wallets.ts` mandava `donarafa://card/…`,
um scheme que nunca existiu.

- `src/App.tsx`: `HashRouter` → `BrowserRouter`. O `vercel.json` já tinha o rewrite
  `/(.*) → /index.html`, então o caminho real funciona em produção sem mudança de hosting.
- `src/lib/router.ts`: `navigate()` usa `window.location.assign`; `currentRoute()` lê pathname.
- Links internos `#/admin` → `/admin` (RegisterPage, CounterPage).
- `src/pages/CardPage.tsx`: `shareUrl` = `${origin}/c/${token}`.
- `supabase/functions/issue-card/index.ts`: `linksModuleData.uris[0].uri` = `${base}/c/${qrToken}`.
- `supabase/functions/stamp-card/index.ts`: reimpõe `linksModuleData` a cada selo, migrando
  objetos antigos sem reemitir cartão.
- `src/lib/wallets.ts`: `donarafa://` → `${baseUrl}/c/${qrToken}`; assinatura ganhou `baseUrl`.

Verificado (real, não inferido):
- `tsc --noEmit` exit 0 · `npm test` **10/10** · `npm run build` OK (`index-BxbhuThC.js`).
- Servidor com fallback SPA local: `/c/<token>`, `/admin`, `/`, `/balcao` → 200; a página
  renderiza "Meu cartão fidelidade" com **5 selos, 2 marcados**, `DR-ZLN9-HRM4`.
- Produção Vercel: `/c/<token>` 200 e a página mostra o cartão do Ryan com `2 de 5 selos`.
  Antes a mesma URL sem hash caía na home.
- Functions redeployadas para produção (`issue-card`, `stamp-card`).
- **Objetos da Wallet migrados por PATCH na API** (a API `loyaltyObject` não tem `delete`):
  - `…loyalty-object-78fde5c1…` → `active`, link `…/c/cb408717-…` (Ryan, `DR-ZLN9-HRM4`).
  - `…loyalty-object-c16cbbfa…` → `active`, link `…/c/0af71d4e-…` (Wanessa, `DR-YH8X-K95F`).
  - 4 objetos órfãos (tokens de cartões já apagados) marcados `EXPIRED`.
- Ambos os links `active` respondem **HTTP 200** em produção.

Erro próprio corrigido no caminho: o objeto `78fde5c1` foi inicialmente linkado ao token
`251d61d3`, que era do cartão de QA já deletado — corrigido para o token real do Ryan.

Observação de arquitetura: `issue-card` **não cria** o objeto no Google, só assina o JWT de
"Salvar no Google Wallet". O objeto nasce no toque do cliente; por isso os objetos antigos
precisaram de PATCH manual.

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

## 2026-12-29 (2) — sincronização dos objetos ACTIVE na Google Wallet

Auditoria pós-correção do botão encontrou duas incoerências reais nos objetos já salvos:

1. `…loyalty-object-78fde5c1…` (Ryan) estava com `accountId = DR-V9PM-YSRN` — número do
   cartão de QA que foi apagado. O link apontava para o token certo, então o cliente via
   um número na Wallet e outro na web.
2. O mesmo objeto exibia `heroImage = stampring-5` e `loyaltyPoints = 5/5` enquanto o
   banco tinha `stamps = 2`.
3. `…loyalty-object-c16cbbfa…` (Wanessa) estava **sem `heroImage`** — a faixa de selos
   não aparecia.

Correção via `PUT` no objeto inteiro (o `PATCH` com `updateMask` não altera `accountId`
nem `barcode`), preservando `classId`/`version`/`textModulesData`:

- Ryan → `accountId DR-ZLN9-HRM4`, `2/5`, `stampring-2`, link `…/c/cb408717-…`
- Wanessa → `accountId DR-YH8X-K95F`, `0/5`, `stampring-0`, link `…/c/0af71d4e-…`

Estado final verificado (2 objetos ACTIVE, ambos coerentes banco ↔ Wallet ↔ página):
```
DR-ZLN9-HRM4  2/5  stampring-2  /c/cb408717-…   HTTP 200  banco==wallet  OK
DR-YH8X-K95F  0/5  stampring-0  /c/0af71d4e-…   HTTP 200  banco==wallet  OK
```

Lição de API: `loyaltyObject` **não tem `delete`**, `PATCH`/`updateMask` não mexe em
`accountId`/`barcode` — para esses campos use `PUT` com o objeto completo. E `state` só
aceita `active`/`inactive`/`expired` (minúsculo na resposta; `EXPIRED` no corpo funciona).

## 2026-12-29 (3) — confirmação de persistência do progresso

Estado do projeto verificado ponta a ponta (não inferido):

- `HEAD` local = `refs/heads/main` remoto = `88b53eb` — árvore limpa, zero arquivos pendentes.
- Branch de trabalho: `003-premium-ux`.
- Produção Vercel: `/`, `/admin`, `/balcao` e os três `/c/<token>` → **200**.
- Banco de produção: 3 cartões `active`.

| Cartão | Titular | Selos | `/c/<token>` |
|---|---|---|---|
| `DR-ZLN9-HRM4` | Ryan | 2 | 200 |
| `DR-YH8X-K95F` | Wanessa | 0 | 200 |
| `DR-TW9L-25WM` | Fraga | 0 | 200 |

`DR-TW9L-25WM` é emissão **posterior** à correção (03:18, token `7764bf98-…`) — prova de que
o `issue-card` em produção já gera cartões com o link `/c/<token>` correto desde o nascimento,
sem depender de migração. Não apresenta `heroImage` na Wallet porque o objeto só nasce no toque
em "Salvar"; até lá o cartão existe apenas no banco.

Pendente (fora do meu alcance): toque físico no botão dentro do app da Google Wallet, num
aparelho real. Pela API o link responde 200 e `accountId`/selos/faixa conferem com o banco.
