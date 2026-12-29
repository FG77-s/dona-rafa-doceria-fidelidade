# Research: Selos na Google Wallet — o que é possível

**Feature**: 003-premium-ux
**Data**: 2026-12-28
**Fonte**: documentação oficial Google Wallet (Loyalty Template, LoyaltyObject REST,
Brand guidelines), consultada em 2026-12-28.

## Pergunta

É possível reproduzir na Google Wallet exatamente o cartão da versão web, com cinco
espaços circulares que se preenchem?

**Resposta: não, não exatamente.** A Wallet renderiza o pass a partir de um template
fixo com campos nomeados. Não existe posicionamento livre. Dá para chegar perto — mas
não idêntico.

## As três limitações concretas

### 1. Uma imagem de módulo por nível

> `imageModulesData` — The maximum number of these fields displayed is 1 from object
> level and 1 for class object level.
> — LoyaltyObject REST reference

E nas brand guidelines:

> `imageModulesData` — Use only one `imageModulesData` either in your class or in the
> objects you create.

O código atual (`issue-card` e `stamp-card`) envia **cinco** `imageModulesData`, um por
selo. O Google aceita o POST (não valida a contagem no create), mas **renderiza no
máximo uma**. É por isso que os selos não aparecem no celular do cliente.

### 2. O template pode ser sobrescrito, mas só com seções fixas

`class.classTemplateInfo.cardTemplateOverride.cardRowTemplateInfos[]` permite linhas
com 1, 2 ou 3 itens (recomendado: no máximo 2 linhas). Cada item é um seletor de campo:

```
{"fieldPath": "class.textModulesData['meu-campo']"}
```

Isso dá no máximo **6 slots de texto** — e cada slot é rótulo + valor textual, não
uma imagem circular livremente posicionada.

### 3. Imagem única em largura total

`heroImage` (recomendado 1032×812) e `imageModulesData.mainImage` (mínimo 1860px de
largura) são renderizadas em **largura total**, abaixo dos campos. Uma faixa
horizontal, não uma fileira de cinco círculos.

## Alternativas, da melhor para a mais limitada

| # | Alternativa | Fidelidade | Estado |
|---|---|---|---|
| A | Uma única imagem dos 5 círculos numa faixa horizontal, gerada no servidor com os selos preenchidos, enviada como **um** `heroImage` por PATCH a cada selo | Alta — parece o cartão web, vira uma "tira de selos" | **Implementado** |
| B | Progresso como texto nos campos do template: `3 de 5 selos` | Baixa, mas legível e nativo | **Implementado** |
| C | Template sobrescrito com 6 `textModulesData` para simular 5 slots de selo com `●`/`○` | Média; depende de fontes do sistema renderizarem os glifos | Descartado — feio e frágil |
| D | Cartão web dentro de WebView nativa no app próprio | Total, mas exige app publicado | Fora de escopo |
| E | `.pkpass` da Apple com `strip.png` | Alta no iOS; certificado Apple pendente | Já previsto, pausado |

### Por que a alternativa A

O Google permite **uma** imagem de módulo (ou um `heroImage`) renderizada em largura
total. Se essa imagem contiver os cinco círculos já compostos pelo servidor, o cliente
vê exatamente o padrão visual do cartão web — atualizado a cada PATCH. O custo é
pré-compor a faixa antes de enviar.

Duas rotas para compor a imagem, ambas válidas:

- **Rota 1 (adotada)**: uma faixa por estado de progresso (0..5), seis PNGs estáticos
  publicados em `/wallet/`. Zero computação no servidor, zero dependência nova, cache
  do próprio Google. É o que esta feature entrega.
- **Rota 2 (evolução)**: gerar a faixa dinamicamente num endpoint de imagem. Melhor
  quando houver mais de um tamanho de cartão ou variação por cliente.

Seis arquivos estáticos resolvem o caso: o progresso só tem seis estados possíveis.

## Impacto no código existente

- `issue-card` passa a enviar **um** `heroImage` com a faixa do estado atual, e mantém
  os `textModulesData` com o progresso em selos.
- `stamp-card` faz PATCH do mesmo campo ao marcar o selo.
- Os cinco `imageModulesData` individuais saem — eram o motivo de nada aparecer.
