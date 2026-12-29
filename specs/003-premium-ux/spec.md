# Feature Specification: Experiência Premium e Selos no Cartão

**Feature Branch**: `003-premium-ux`

**Created**: 2026-12-28

**Status**: Draft

**Input**: User description: "Quero aprimorar o projeto, tanto em sua parte funcional quanto visual. A ideia é transformar a experiência do cliente em algo mais sofisticado, intuitivo, moderno e exclusivo, transmitindo a identidade de uma doceria premium."

## Contexto

O sistema de fidelidade já está em produção: cadastro, cartão na Google Wallet,
leitura de QR pelo caixa, registro de compra e marcação de selo funcionam. Esta
feature **não reescreve** esse núcleo — ela corrige a apresentação do programa,
elimina a linguagem de "pontos" e eleva o acabamento visual.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Selos visíveis dentro do cartão (Priority: P1)

O cliente abre a página do cartão e vê, **dentro do próprio cartão**, cinco
círculos que representam os selos. Cada compra validada acende um círculo.

**Why this priority**: é o coração do programa. Hoje os selos aparecem num bloco
separado abaixo do cartão, o que quebra a leitura de "cartão de fidelidade".

**Independent Test**: abrir a página do cartão com 0, 2 e 5 selos e conferir que
os círculos corretos estão acesos, dentro da área do cartão.

**Acceptance Scenarios**:

1. **Given** cliente com 0 selos, **When** abre o cartão, **Then** vê 5 círculos vazios alinhados dentro do cartão.
2. **Given** cliente com 3 selos, **When** abre o cartão, **Then** vê 3 círculos preenchidos e 2 vazios.
3. **Given** o caixa escaneia o QR e confirma a compra, **When** o cliente recarrega o cartão, **Then** o selo novo já aparece preenchido.
4. **Given** o quinto selo é marcado, **When** o cliente abre o cartão, **Then** vê a mensagem de ciclo completo e o contador volta a zero.

---

### User Story 2 - Programa fala em selos, nunca em pontos (Priority: P1)

Todo texto do programa de fidelidade usa "selos". "Pontos" desaparece da
interface do cliente e do painel do admin.

**Why this priority**: dois sistemas de contagem simultâneos confundem o cliente
e o atendente.

**Independent Test**: varrer a interface renderizada e o HTML do bundle por
"ponto" e "pontos"; nenhuma ocorrência.

**Acceptance Scenarios**:

1. **Given** a página do cartão, **Then** nenhum texto diz "pontos".
2. **Given** o painel do admin, **Then** o histórico e o saldo falam em selos.
3. **Given** o cartão na Google Wallet, **Then** o campo de progresso está rotulado "Selos".

---

### User Story 3 - Página do cartão dedicada e alcançável (Priority: P1)

O cliente consegue reabrir o próprio cartão depois, sem refazer o cadastro.

**Why this priority**: hoje o cartão só existe na tela de sucesso do cadastro.
Fechou a aba, perdeu o acesso. E o link do cartão na Wallet aponta para um scheme
`donarafa://` que não existe.

**Independent Test**: acessar `/c/<qr_token>`, ver o cartão com selos e QR; clicar
no link do cartão na Wallet e cair na mesma página.

**Acceptance Scenarios**:

1. **Given** um `qr_token` válido, **When** o cliente abre `/c/<token>`, **Then** vê o cartão com selos e QR.
2. **Given** a página do cartão, **When** clica em "Salvar este link", **Then** o link é copiado.
3. **Given** o cartão na Google Wallet, **When** o cliente toca no link do cartão, **Then** o navegador abre a página do cartão daquele cliente.
4. **Given** um token inválido, **When** abre `/c/<token>`, **Then** vê uma mensagem clara e o caminho para se cadastrar.

---

### User Story 4 - Identidade visual rosé premium (Priority: P2)

Cliente e admin veem uma marca coerente: fundo rosé com padrão delicado de doces,
cartão com acabamento de produto exclusivo.

**Why this priority**: é o diferencial percebido. Sem isso o sistema parece
template genérico.

**Independent Test**: inspeção visual das três telas (cadastro, cartão, admin) e
do cartão na Wallet.

**Acceptance Scenarios**:

1. **Given** qualquer tela, **Then** o fundo é rosé com padrão decorativo de doces, legível.
2. **Given** o cartão, **Then** o chip tem desenho próprio e posição equilibrada.
3. **Given** o cartão, **Then** existe um reflexo diagonal suave, sem cobrir texto.

---

### User Story 5 - Cadastro com a mesma identidade do cartão (Priority: P2)

O formulário de cadastro parece parte do mesmo produto que a página do cartão.

**Independent Test**: comparar cadastro e cartão lado a lado; mesma paleta,
mesmo padrão de fundo, mesma tipografia.

**Acceptance Scenarios**:

1. **Given** o cadastro, **Then** usa o mesmo fundo e a mesma paleta do cartão.
2. **Given** o cadastro em celular, **Then** campos e botão ocupam a largura sem corte.

---

### Edge Cases

- Cliente sem `stamps` no payload (cartão emitido antes da migration 007) → tratar como 0.
- `/c/<token>` com token revogado ou de cartão cancelado → mensagem de cartão inativo.
- Google Wallet sem a imagem dos selos publicada → objeto ainda deve ser criado; selo é reforço visual, não requisito.
- Cliente completa o ciclo: `stamps` volta a 0 e `cycles_completed` sobe — a tela precisa celebrar o prêmio sem perder o progresso.
- Navegador sem suporte a `localStorage` → página do cartão continua funcionando via URL.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O cartão do cliente DEVE exibir cinco indicadores circulares de selo na área do próprio cartão.
- **FR-002**: Cada compra validada DEVE preencher um indicador automaticamente, sem ação do cliente além de recarregar.
- **FR-003**: O quinto selo DEVE fechar o ciclo, registrar o prêmio e reiniciar o contador.
- **FR-004**: Nenhum texto de interface DEVE usar "ponto" ou "pontos" para o programa de fidelidade.
- **FR-005**: O progresso do programa DEVE ser expresso em selos (N de 5) em todas as telas, inclusive no cartão da Google Wallet.
- **FR-006**: O sistema DEVE expor uma página de cartão endereçável por `qr_token`, utilizável depois do cadastro.
- **FR-007**: O link do cartão na Google Wallet DEVE apontar para essa página web.
- **FR-008**: O cartão DEVE ter proporção de cartão de pagamento, chip próprio e reflexo diagonal.
- **FR-009**: As telas de cadastro, cartão e admin DEVEM compartilhar fundo rosé com padrão decorativo de confeitaria.
- **FR-010**: O cartão na Google Wallet DEVE continuar sendo emitido e atualizado (integração preservada).

### Non-Functional Requirements

- **NFR-001**: Nenhuma regra de negócio nova no frontend; saldo e selos vêm do banco.
- **NFR-002**: Sem novas dependências npm.
- **NFR-003**: Layout utilizável de 320px a 1440px.
- **NFR-004**: Contraste de texto conforme WCAG AA sobre o fundo rosé.
- **NFR-005**: Assets decorativos como SVG/CSS, sem requisições extras de rede pesadas.

### Key Entities

- **Cartão**: identificado por `qr_token`; carrega número, titular, selos (0..4), ciclos completos.
- **Selo**: unidade de progresso; 5 fecham um ciclo e liberam o prêmio.

## Success Criteria *(mandatory)*

- **SC-001**: Abrir `/c/<token>` mostra cartão com 5 círculos refletindo o estado real do banco.
- **SC-002**: `grep -ri "pontos"` no que é renderizado encontra zero ocorrências de programa.
- **SC-003**: Link do cartão na Wallet abre a página web do cliente correto.
- **SC-004**: Cadastro, cartão e admin compartilham paleta e padrão de fundo.
- **SC-005**: Cadastro conclui e emite cartão na Wallet em produção, como antes.
- **SC-006**: Layout sem transbordo horizontal em 320px.

## Assumptions

- O QR do cartão é bearer token: quem tem o link vê o cartão. É o mesmo modelo do QR impresso no balcão.
- A tabela `customers.points_balance` continua existindo no banco; só deixa de ser exibida como "pontos". Não há migration destrutiva nesta feature.
- A ordem de exibição dos 5 selos é da esquerda para a direita, sem reordenação.
