# Design tokens

> Extraído de `agent-vision · design system e telas - Telas.html` (2026-12-10). A implementação está em [`apps/web/src/ui/tokens/`](../../apps/web/src/ui/tokens/).
>
> O arquivo traz 13 telas, sem uma página de design system. Cada tabela diz o que veio do design e o que foi **definido na implementação**.

## Tema padrão

O padrão do app é o **escuro**, como em [`design-plan.md`](design-plan.md). O arquivo de telas rotula o claro como "(padrão)" e desenha quase todas as telas nele. A divergência precisa de confirmação.

## Cores (do design)

| Token | Nome no design | Escuro | Claro |
|---|---|---|---|
| `--color-bg` | `--bg` | `#0A0E17` | `#F2F5FA` |
| `--color-surface-1` | `--s1` | `#111725` | `#FFFFFF` |
| `--color-surface-2` | `--s2` | `#182032` | `#F6F8FC` |
| `--color-surface-3` | `--s3` | `#202A40` | `#E9EEF7` |
| `--color-border` | `--border` | `#2C3852` | `#D3DCEB` |
| `--color-border-strong` | `--borderx` | `#6B7CA3` | `#6E7F9E` |
| `--color-text` | `--text` | `#E8EEF9` | `#0F1728` |
| `--color-text-2` | `--text2` | `#B4C0D6` | `#37435B` |
| `--color-text-muted` | `--muted` | `#95A2BC` | `#4E5B74` |
| `--color-accent` | `--accent` | `#3FE0F0` | `#006272` |
| `--color-on-accent` | `--onaccent` | `#04262C` | `#FFFFFF` |
| `--color-focus` | `--focus` | `#9AF5FF` | `#0055C4` |
| `--color-active` | `--active` | `#3FE0F0` | `#006272` |
| `--color-done` | `--done` | `#6EE7A8` | `#12643A` |
| `--color-no-signal` | `--nosignal` | `#FFC35C` | `#7D4B00` |
| `--color-idle` | `--idle` | `#BCAEF8` | `#53409F` |
| `--color-never-called` | `--never` | `#9BA5BA` | `#4E5B74` |
| `--color-danger` | `--danger` | `#FF9494` | `#A8231C` |
| `--color-gold` | `--gold` | `#FFD25A` | `#725300` |

### Paleta dos agentes

| Token | Escuro | Claro |
|---|---|---|
| `--color-agent-1` | `#6DDDEF` | `#0C606D` |
| `--color-agent-2` | `#FCD99D` | `#8A5804` |
| `--color-agent-3` | `#B38DF6` | `#3F0C98` |
| `--color-agent-4` | `#D9F0AA` | `#537314` |
| `--color-agent-5` | `#F79AC0` | `#8C0B41` |
| `--color-agent-6` | `#70A9F7` | `#07387E` |
| `--color-agent-7` | `#F8937F` | `#7F1B07` |
| `--color-agent-8` | `#98E5C9` | `#1A6A4C` |
| `--color-agent-9` | `#E467E4` | `#540F54` |
| `--color-agent-10` | `#D5C592` | `#5F5124` |
| `--color-agent-11` | `#8487F5` | `#0B0F88` |
| `--color-agent-12` | `#2AD964` | `#0F5727` |

O contraste (4,5:1 para texto, 3:1 para borda forte e foco) é verificado por teste em `tokens.test.ts`.

`--color-backdrop` (fundo do diálogo modal) foi definido na implementação.

## Sombras e brilho (do design)

| Token | Escuro | Claro |
|---|---|---|
| `--shadow-1` | `0 1px 2px` preto 45% | `0 1px 2px` `rgb(15 23 40)` 12% |
| `--shadow-2` | `0 8px 24px` preto 50% | `0 8px 24px` 14% |
| `--shadow-3` | `0 20px 48px` preto 60% | `0 20px 48px` 22% |
| `--shadow-glow` | anel de 1px 45% e brilho de 16px 35% do ciano | anel de 1px 35% e brilho de 14px 25% |

## Tipografia

Famílias do design, empacotadas no build (subconjunto latino, licença OFL em `ui/tokens/fonts/OFL.txt`):

| Token | Fonte | Pesos | Uso |
|---|---|---|---|
| `--font-ui` | Inter | 400, 500, 600, 700 | interface |
| `--font-mono` | JetBrains Mono | 400, 500, 700 | números, tokens, tempos, caminhos |
| `--font-pixel` | Pixelify Sans | 400, 600, 700 | marca e rótulos da cena |

| Token | Tamanho |
|---|---|
| `--font-size-xs` / `sm` / `md` / `base` | 11 / 12 / 13 / 14 px |
| `--font-size-lg` / `xl` / `2xl` / `3xl` | 16 / 18 / 20 / 24 px |
| `--font-size-display-sm` / `md` / `lg` | 28 / 32 / 40 px (apresentação) |

Os tamanhos vêm do design, convertidos para `rem`. A cena usa também 9, 10, 15 e 22 px, que não viraram token. As duas alturas de linha (1,35 e 1,45) resumem os valores em pixels das telas e foram definidas na implementação.

## Espaçamento, raios e medidas

| Grupo | Valores | Origem |
|---|---|---|
| `--space-1, 2, 3, 4, 6, 8, 12` | 4, 8, 12, 16, 24, 32, 48 px | escala de 4 px (ADR-011). As telas usam também 2, 3, 5, 6, 10 e 14 px, normalizados para a escala |
| `--radius-sm` / `tab` / `md` / `lg` / `pill` | 4 / 6 / 8 / 12 / 999 px | design |
| `--size-control-sm` / `md` / `lg` | 32 / 36 / 44 px | design |
| `--size-header`, `--size-row`, `--size-badge` | 52, 52, 24 px | design |
| `--size-dialog`, `--size-prose` | 480, 560 px | prose: design; diálogo: implementação |
| `--border-width`, `--indicator-width` | 1, 2 px | design |

## Definidos na implementação (o design não traz)

| Item | Valor | Observação |
|---|---|---|
| Foco visível | contorno de 2 px em `--color-focus`, afastado 2 px | o design só dá a cor |
| Hover, ativo, desabilitado | filtro de brilho, `--color-surface-3`, opacidade 50% | as telas só mostram o estado normal e o selecionado |
| `--z-skip-link` | 20 | não há escala de z-index no design |
| `--duration-fast` / `base` / `slow` | 120 / 200 / 400 ms | não há animações no design; todas viram 0 com `prefers-reduced-motion` |
| `--easing-standard` | `cubic-bezier(0.2, 0, 0, 1)` | |

## Componentes sem desenho no design

- **Diálogo de confirmação:** a instalação confirma na própria página; o diálogo do kit segue o estilo do popover do agente.
- **Tabela:** segue a lista do Histórico.
- **Tooltip, toast, select, input, skeleton:** aparecem em parte nas telas, mas ficam para as histórias que os usam.

## Ícones de estado (do design)

| Estado | Ícone | Texto | Cor |
|---|---|---|---|
| ativo | triângulo preenchido | Ativo | `--color-active` |
| concluído | marca de conferido | Concluído | `--color-done` |
| sem sinal | triângulo de alerta | Sem sinal | `--color-no-signal` |
| aguardando | barras de pausa | Aguardando | `--color-idle` |
| nunca chamado | círculo tracejado | Nunca chamado | `--color-never-called` |

## Cores da cena

Pisos, paredes e móveis usam cores fixas dentro das ilustrações. Não viraram tokens: serão extraídas na Fase 5b, junto com o atlas.
