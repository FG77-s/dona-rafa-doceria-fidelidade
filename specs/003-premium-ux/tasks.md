---
description: "Task list for Dona Rafa premium UX feature 003"
---

# Tasks: Premium UX e Selos no Cartão

**Input**: `specs/003-premium-ux/` (spec.md, research.md, plan.md)
**Branch**: `003-premium-ux`

## Phase 1: Design System Rosé

- [ ] T001 Reescrever a paleta em `src/styles.css` para tons rosé (`--rose-*`, `--blush-*`, `--wine-*`) mantendo os nomes `--choco`, `--cocoa`, `--muted`, `--error` usados pelo resto do CSS
- [ ] T002 Criar `src/components/AppBackdrop.tsx` com padrão SVG de mini fatias de bolo e cupcakes em opacidade baixa, `aria-hidden`, sem bloquear clique
- [ ] T003 Aplicar tipografia premium (serifada de display para títulos, sem fonte externa) e escala de espaçamento

## Phase 2: Selos Dentro do Cartão

- [ ] T004 Reescrever `src/components/StampStrip.tsx` como círculos (`StampCircles`): cheio = massa rosé com contorno, vazio = anel tracejado
- [ ] T005 Criar `src/components/LoyaltyCard.tsx` com `pay-card` (proporção 1.586), chip redesenhado, reflexo diagonal, nome, número e os 5 círculos **dentro** do cartão
- [ ] T006 Remover o bloco "Seus selos" separado de `RegisterPage.tsx` (selos passam a viver só dentro do cartão)

## Phase 3: Página do Cartão `/c/:token`

- [ ] T007 Adicionar `fetchCardByToken(token)` em `src/lib/api.ts`
- [ ] T008 Criar `src/pages/CardPage.tsx` (carregando / erro / ativo / ciclo completo) com QR e botão copiar link
- [ ] T009 Registrar rota `/c/:token` em `src/App.tsx`
- [ ] T010 Guardar `qr_token` em `localStorage` no cadastro e exibir atalho "Meu cartão" no cadastro

## Phase 4: Linguagem de Selos

- [ ] T011 Substituir "Pontos"/"pontos" por "Selos"/"selos" em `RegisterPage.tsx`, `AdminPage.tsx`, `src/lib/wallets.ts`
- [ ] T012 Atualizar `textModulesData`/`loyaltyPoints` de `issue-card` e `stamp-card` para rótulo "Selos"

## Phase 5: Wallet com Faixa de Selos

- [ ] T013 Gerar `public/wallet/stampring-{0..5}-1032x812.png` (seis estados)
- [ ] T014 `issue-card`: trocar os 5 `imageModulesData` por um `heroImage` com a faixa do estado atual
- [ ] T015 `stamp-card`: PATCH com `heroImage` do novo estado
- [ ] T016 Link do cartão na Wallet aponta para `PUBLIC_BASE_URL/#/c/<qr_token>`

## Phase 6: Verificação

- [ ] T017 `npx tsc --noEmit` sem erros
- [ ] T018 `npm test` verde
- [ ] T019 `npm run build` sem erro; conferir que os PNGs estão em `dist/wallet/`
- [ ] T020 Publicar na Vercel e confirmar `content-type: image/png` nos PNGs novos
- [ ] T021 Criar objeto de teste no Google e confirmar `heroImage` presente e 1 módulo de imagem
- [ ] T022 Varredura de "pontos" no bundle publicado → zero
