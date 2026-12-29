---
description: "Task list for Dona Rafa premium UX feature 003"
---

# Tasks: Premium UX e Selos no Cartão

**Input**: `specs/003-premium-ux/` (spec.md, research.md, plan.md)
**Branch**: `003-premium-ux`

## Phase 1: Design System Rosé

- [x] T001 Reescrever a paleta em `src/styles.css` para tons rosé (`--rose-*`, `--blush-*`, `--wine-*`) mantendo os nomes `--choco`, `--cocoa`, `--muted`, `--error` usados pelo resto do CSS
- [x] T002 Criar `src/components/AppBackdrop.tsx` com padrão SVG de mini fatias de bolo e cupcakes em opacidade baixa, `aria-hidden`, sem bloquear clique
- [x] T003 Aplicar tipografia premium (serifada de display para títulos, sem fonte externa) e escala de espaçamento

## Phase 2: Selos Dentro do Cartão

- [x] T004 Reescrever `src/components/StampStrip.tsx` como círculos (`StampCircles`): cheio = massa rosé com contorno, vazio = anel tracejado
- [x] T005 Criar `src/components/LoyaltyCard.tsx` com `pay-card` (proporção 1.586), chip redesenhado, reflexo diagonal, nome, número e os 5 círculos **dentro** do cartão
- [x] T006 Remover o bloco "Seus selos" separado de `RegisterPage.tsx` (selos passam a viver só dentro do cartão)

## Phase 3: Página do Cartão `/c/:token`

- [x] T007 Adicionar `fetchCardByToken(token)` em `src/lib/api.ts`
- [x] T008 Criar `src/pages/CardPage.tsx` (carregando / erro / ativo / ciclo completo) com QR e botão copiar link
- [x] T009 Registrar rota `/c/:token` em `src/App.tsx`
- [~] T010 **PARCIAL** — atalho "Abrir meu cartão" feito (`Link to={`/c/${card.qr_token}`}`);
  `localStorage` do `qr_token` **NÃO** implementado. Motivo: o cartão já abre pelo token da URL e
  guardar o token em claro no navegador amplia exposição sem necessidade (o token é a credencial).

## Phase 4: Linguagem de Selos

- [x] T011 Substituir "Pontos"/"pontos" por "Selos"/"selos" em `RegisterPage.tsx`, `AdminPage.tsx`, `src/lib/wallets.ts`
- [x] T012 Atualizar `textModulesData`/`loyaltyPoints` de `issue-card` e `stamp-card` para rótulo "Selos"

## Phase 5: Wallet com Faixa de Selos

- [x] T013 Gerar `public/wallet/stampring-{0..5}-1032x812.png` (seis estados)
- [x] T014 `issue-card`: trocar os 5 `imageModulesData` por um `heroImage` com a faixa do estado atual
- [x] T015 `stamp-card`: PATCH com `heroImage` do novo estado
- [x] T016 Link do cartão na Wallet aponta para `PUBLIC_BASE_URL/#/c/<qr_token>`

## Phase 6: Verificação

- [x] T017 `npx tsc --noEmit` sem erros
- [x] T018 `npm test` verde
- [x] T019 `npm run build` sem erro; conferir que os PNGs estão em `dist/wallet/`
- [x] T020 Publicar na Vercel e confirmar `content-type: image/png` nos PNGs novos
- [x] T021 Criar objeto de teste no Google e confirmar `heroImage` presente e 1 módulo de imagem
- [x] T022 Varredura de "pontos" no bundle publicado → zero
