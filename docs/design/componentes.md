# Kit `src/ui/kit/` — contrato dos componentes

Medidas em px, tiradas das pranchas **Componentes 1 e 2** (`docs/design/reference/ComponentesA*.html`,
`ComponentesB*.html`). Toda cor, sombra, raio e fonte vem de `var(--token)`; nada de hex no componente.

Cinco estados valem para todo controle: **padrão, hover, foco visível, ativo, desabilitado**.
Regras que não mudam por componente:

| Estado | Como se mostra |
|---|---|
| hover | superfície sobe um nível (`--surface-2` → `--surface-3`) |
| foco | `outline: 2px solid var(--focus); outline-offset: 2px` — nunca removido, nunca só sombra |
| ativo | `translateY(1px)` + sombra interna; em cartão e item, borda `--accent` |
| desabilitado | `opacity: .5`, borda tracejada, `disabled` de verdade (não só visual) |

Estado de agente **nunca é só cor**: sempre ícone + texto (RNF21).
▶ ativo · ✓ concluído · ⚠ sem sinal · ⏸ aguardando · ◌ nunca chamado.

---

## Controles

### Botão
Altura 36 (26, 30, 32, 44 e 48 também existem) · raio 8 · padding lateral 14 · gap 8 · fonte 600 13px sans · borda 1px.

| Variante | Fundo | Texto | Borda |
|---|---|---|---|
| primário | `--accent` | `--on-accent` | `--accent` |
| secundário | `--surface-2` | `--text` | `--border-strong` |
| fantasma | transparente | `--text` | transparente |
| perigo | `--surface-2` | `--danger` | `--danger` |

Hover do primário: `filter: brightness(1.12)` + `--glow`. Ícone opcional de 16px antes do rótulo.

### Botão-ícone
Quadrado 36×36 (28 e 32 em barras), raio 8, ícone 18, borda `--border-strong`, fundo `--surface-2`.
`aria-label` e `title` obrigatórios — nunca existe texto visível.

### Select de projeto / time / sessão
Altura 36 · raio 8 · borda `--border-strong` · padding 0 10 · rótulo 12px `--text-muted` + valor 13px `--text` + chevron 14.
`aria-haspopup="listbox"`, `aria-label="rótulo: valor"`. Ativo (aberto): borda `--accent` + `--glow`.

### Abas
Botão de 36 de altura, padding 0 12, raio 6 6 0 0, sublinhado de 2px em `--accent` na selecionada
(600 `--text`; as outras 500 `--text-2`). `role="tablist"` / `role="tab"` / `aria-selected`, gap 4.
Usadas em dois lugares: seções do app (Ao vivo · Time · Resumo) e painel direito (Árvore · Sequência).

### Chip contador
Pílula de 32 de altura, padding 0 12, borda `--border`, fundo `--surface-2`, ícone 12 + número mono 14/700 + rótulo 12.
Clicar filtra o time. Ativo: borda na cor do próprio contador.

### Campo de texto (instruções do agente)
Área de 360×256 na aba Time · raio 8 · borda `--border` · fundo `--bg` · mono 12/20 · padding 12 14.
Três estados, nesta ordem de uso:

1. **Leitura** — rodapé com o caminho `.claude/agents/<nome>.md` à esquerda e botão *Editar* à direita.
2. **Editando** — borda `--accent`, cursor visível, rodapé `Ctrl+S salva · Esc cancela` + *Descartar* + *Salvar*.
   Nada vai para o disco sem clique; `Esc` descarta.
3. **Sem permissão de escrita** — campo a 50%, aviso `⚠ A pasta perdeu a permissão de escrita` + *Reautorizar*.

Se o arquivo mudar no disco durante a edição, não sobrescreva: mostre o estado "conflito de edição"
(`docs/design/telas/estados.md`).

### Seletor de cor do agente
12 quadrados de 32, raio 8, grade de 6 por linha, gap 8 (largura total 232).
A cor atual leva ✓ e anel duplo (`0 0 0 2px var(--surface-1), 0 0 0 4px var(--accent)`).
Cor já usada por outro agente do time: fundo a 28%, ✕ em `--text-muted`, não clicável,
`title="em uso por <agente>"`. A escolha é do app (por projeto) e **não** altera o arquivo do agente.
Regra em `src/ui/tokens/agents.ts`.

---

## Dados

### Avatar-robô
Só a cabeça (busto de 20×20 do sprite), sempre em **escala inteira**: 20, 40, 60 px na interface
(24/32/48 em botões antigos: use 20/40/60). `image-rendering: pixelated` e nada de meio pixel.
Sem sinal: paleta cinza + visor apagado. `aria-label` = nome do agente (+ ", sem sinal").

### Badge de estado
Pílula de 24 (altura = tamanho + 12), borda 1px na cor do estado, ícone + texto na mesma cor. Não é clicável.

### Tag
18 de altura, raio 4, fundo `--surface-3`, borda `--border`, 600 11px. Usada para modelo, ferramentas e marcas
("em paralelo", "2ª chamada", "aninhada", "automático").

### Cartão de agente
304×176 (250 no catálogo) · raio 12 · padding 16 · gap 10.
Linha 1: avatar 60 + nome 14/700 na cor do agente + `modelo <x>` mono 12.
Bloco de descrição com 40 de altura fixa (corta no overflow). Rodapé: badge de estado + nº de ferramentas mono 11.
Cartão inválido: borda `--state-no-signal`, faixa superior com ⚠ e o motivo, botão *Copiar caminho*.

### Item da barra lateral
216×48 · avatar 40 · nome 13/600 · ação atual 12 com reticências · ícone de estado 14 à direita.
Selecionado: fundo `--surface-3` + `inset 0 0 0 1px var(--accent)`.
Os itens vêm agrupados por estado, com rótulo de grupo em caixa alta 11px e 16 de respiro entre grupos.

### Item de feed
Altura 28 · hora mono 12 `--text-muted` · avatar 20 · nome em negrito na cor do agente · mensagem com reticências.
O feed fica embaixo da cena: 148px (4 linhas) em janela alta, 124px (3 linhas) abaixo de 850px.

### Item de sequência
300×76 · número em círculo de 22 · nome na cor do agente · estado + tempo em mono 12 à direita ·
descrição 12 com reticências · linha de tags.

### Nó da árvore de chamadas
Linha de 40, botão interno de 36, guia de 18px com borda esquerda 2px por nível de profundidade.
`role="treeitem"` + `aria-level`. Setas navegam, → expande.

### Tabela
Cabeçalho 32 com borda inferior `--border-strong`; linhas de 36 (28 e 44 nas pranchas de Fundamentos),
borda `--border` entre linhas, 13px.

### Skeleton
Blocos `--surface-3`, raio 6, pulso de 1,2s — parado em `prefers-reduced-motion`. `role="status"`.

### Estado vazio
Bloco centralizado: arte (robô ou badge) + título 16/700 + texto 13 `--text-2` + um botão primário.
400×260 por padrão; 424×330 nas células da prancha Estados.

---

## Sobreposições

### Popover do agente
300 de largura · raio 12 · `--surface-2` · borda `--border-strong` · `--shadow-3` · padding 14.
Avatar 40 + nome + modelo/chamador, descrição da tarefa, badge, e tabela de tokens
(entrada, saída, cache leitura, cache escrita, total) em linhas de 20.
`role="dialog"`, foco preso, `Esc` fecha e devolve o foco ao gatilho.

### Toast "ding!"
300×56 · raio 12 · `--surface-2` · `--shadow-2` · avatar 40 + "ding!" em fonte pixel + nome + motivo + fechar.
Some em 5s; pausa em hover e foco; desligável nas preferências. `role="status"`.

### Tooltip
Fundo `--text`, texto `--bg`, raio 6, 500 12px, padding 5 9. Abre em hover **e** em foco; `Esc` fecha.

### Diálogo de confirmação
480 de largura · raio 16 · padding 20 · `--surface-2` + `--shadow-3`.
Véu atrás do diálogo em `--backdrop` (claro `rgb(15 23 40 / 40%)`, escuro `rgb(0 0 0 / 60%)`).
Título 18/700, texto 13, prévia de diff em mono 12/18 com linhas `+` em `--state-done` sobre `--surface-3`,
e dois botões à direita (secundário + primário). `role="alertdialog"`, foco preso, `Esc` cancela.
Nenhuma escrita em disco acontece sem passar por aqui.
