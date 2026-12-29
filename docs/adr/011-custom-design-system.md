# ADR-011: Design system e visualizações próprios

**Status:** Aceito · 2026-12-10

## Contexto
O produto é visual (time, árvore, sequência de chamadas, linha do tempo) e precisa de identidade própria, acessibilidade AA e zero recursos externos.

## Decisão
- Tokens de design em variáveis CSS (cores, espaçamento em escala de 4 px, tipografia, raios, sombras), com tema claro e escuro.
- Componentes base próprios em `ui/kit/` (botão, cartão, badge de estado, tabela, diálogo, abas, tooltip), acessíveis por teclado.
- Árvore de chamadas, linha do tempo (Gantt) e gráficos do resumo desenhados em SVG próprio.
- Cada agente recebe uma cor e um ícone gerados de forma determinística a partir do nome, para ser reconhecível em todas as telas.
- As telas do design system (`docs/design/`) são a referência visual; substituem o protótipo de baixa fidelidade.
- A cena do escritório é a exceção ao SVG: usa Canvas 2D (ADR-016).

Atualização 2026-12-15 (sem mudar a decisão): os tokens passam a ser exportados do design system e ficam em `src/ui/tokens/` (`tokens.css`, `tokens.ts`, `agents.ts`), não se editam à mão; a cor do agente vem de `agents.ts`.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Biblioteca de componentes pronta | Visual genérico; peso; parte delas carrega fontes externas |
| Biblioteca de grafos (React Flow, Cytoscape) | Pesada para árvore e linha do tempo simples |
| Biblioteca de gráficos | O resumo usa poucos gráficos simples (barras e linhas) |

## Consequências
- (+) Controle total de acessibilidade e de identidade.
- (−) Mais trabalho inicial na Fase 2 (kit e tokens).
