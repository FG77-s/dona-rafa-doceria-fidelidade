# Implementation Plan: Experiência Premium e Selos no Cartão

**Feature**: `003-premium-ux` | **Spec**: `specs/003-premium-ux/spec.md` | **Research**: `research.md`

**Branch**: `003-premium-ux`

## Summary

Quatro frentes que se cruzam num só objetivo: o cartão fidelidade passa a ser um
cartão de verdade, com os selos dentro dele, alcançável por link próprio, falando
em selos, sobre uma identidade rosé.

| Frente | O que muda |
|---|---|
| Selos no cartão (web) | `StampStrip` vira componente de **círculos** e entra **dentro** do `pay-card` |
| Selos na Wallet | 1 `heroImage` com a faixa composta em vez de 5 `imageModulesData` |
| Linguagem | "pontos" → "selos" na UI inteira |
| Identidade | fundo rosé + padrão de doces, chip novo, reflexo refinado, página `/c/<token>` |

## Technical Context

- **Stack**: React 19 + Vite + TypeScript strict (front), Supabase/Postgres + Edge
  Functions (back). Sem dependência nova.
- **Dados**: nenhuma migration nova. `loyalty_cards.stamps` e `cycles_completed` já
  existem (migration 007) e são a fonte da verdade (Constituição III).
- **Assets**: SVGs inline/CSS para o padrão de fundo; PNGs estáticos para a Wallet.
- **Risco principal**: os PNGs da Wallet são validados pelo Google na hora do
  CREATE/PATCH. Precisam estar publicados antes (ver CAPSULE).

## Constitution Check

| Princípio | Aderência |
|---|---|
| I — Stack enxuto | ✅ nenhuma dependência nova |
| II — LGPD | ✅ `/c/<token>` não expõe CPF, e-mail nem celular; só o primeiro nome |
| III — Banco é a verdade | ✅ selos vêm do banco; front não calcula |
| IV — Auditoria imutável | ✅ nenhuma escrita em tabela de negócio nova |
| V — Idempotência | ✅ inalterada |
| VI — Simplicidade | ✅ seis PNGs estáticos em vez de serviço de geração de imagem |
| VII — Testes reais | ✅ `tsc`, `vitest`, e verificação HTTP/Google em produção |

## Complexity Tracking

Sem desvios. Nenhuma abstração nova além de um componente de apresentação
(`StampCircles`) e uma página (`CardPage`).

## Estrutura de arquivos

```
public/wallet/
  stampring-0..5-1032x812.png    faixa de selos para a Wallet (6 estados)

src/
  components/
    StampStrip.tsx               → círculos; usado dentro do cartão
    LoyaltyCard.tsx              NOVO: o cartão inteiro (web e admin)
    AppBackdrop.tsx              NOVO: fundo rosé + padrão de doces
  pages/
    CardPage.tsx                 NOVO: /c/:token — cartão endereçável
    RegisterPage.tsx             usa LoyaltyCard + AppBackdrop
    AdminPage.tsx                linguagem de selos
  lib/
    api.ts                       fetchCardByToken()
  styles.css                     paleta rosé, cartão, chip, banner

supabase/functions/
  issue-card/index.ts            heroImage da faixa + rótulo "Selos"
  stamp-card/index.ts            PATCH do heroImage + rótulo "Selos"
```

## Phases

### Fase 1 — Design system rosé
Paleta, tipografia, padrão de fundo, cartão, chip, botões, campos. Base para tudo.

### Fase 2 — Cartão com selos dentro
`LoyaltyCard` com os círculos posicionados na metade inferior do cartão, chip
redesenhado no topo, reflexo diagonal.

### Fase 3 — Página `/c/:token`
Rota pública, leitura do cartão por token, estados de carregando/erro/ciclo completo,
botão copiar link.

### Fase 4 — Linguagem de selos
Varredura de "pontos" na UI; rótulos da Wallet; painel do admin.

### Fase 5 — Wallet: uma faixa em vez de cinco imagens
Seis PNGs `stampring-N-1032x812.png`; `issue-card` e `stamp-card` trocam
`imageModulesData[]` por `heroImage`; link do cartão aponta para `/c/<token>`.

### Fase 6 — Verificação
`tsc`, `vitest`, build, teste HTTP das rotas, verificação do objeto no Google,
responsividade a 320px.

## Task list

As tasks executáveis estão em `tasks.md`. Cada uma só é marcada depois de
verificação real.
