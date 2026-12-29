# ADR-016: Escritório virtual em pixel art com Canvas 2D

**Status:** Aceito · 2026-12-10

## Contexto
O objetivo central é ver quando o orquestrador chamou outros agentes. Árvore e sequência respondem com precisão, mas exigem leitura. O design aprovado ([`cena.md`](../design/cena.md), [`robos.md`](../design/robos.md)) mostra o time como robôs num escritório em pixel art, visto de cima em 3/4.

## Decisão
- A cena é o centro da aba Ao vivo, ao lado dos painéis de árvore e sequência.
- MVP: mesa de reunião (A), linha de delegação (B), balões e etiquetas (C). As ideias D a H ficam para depois.
- Canvas 2D sem biblioteca, `imageSmoothingEnabled=false`, escala inteira, atlas de sprites local e original.
- A cena só lê o store; não contém regra de negócio. Mapa gerado pelo número de agentes.
- Canvas com `aria-hidden`; os painéis em DOM são a fonte acessível, com `aria-live` no início e fim de chamada.
- `requestAnimationFrame` pausado com a aba oculta (RNF09).

Atualização 2026-12-15 (sem mudar a decisão): o atlas de sprites é gerado a partir de `src/ui/assets/pixel/` (exportado do design system, não editado à mão); medidas e eventos da cena em `docs/design/cena.md` e `robos.md`.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| DOM ou SVG animado | Muitos elementos animados ao mesmo tempo; pior controle de pixel |
| Motor de jogo (Phaser, PixiJS) | Peso desproporcional para uma cena simples |
| Só árvore e sequência | Não entrega o design aprovado |

## Consequências
- (+) A delegação é percebida num olhar; serve bem a demonstrações.
- (−) Mais trabalho no MVP: arte, animação e caminho em grade (Fase 5b).
- (−) Duas representações do mesmo estado precisam ficar coerentes.
