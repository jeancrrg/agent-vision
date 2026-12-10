# ADR-006: Arquitetura hexagonal com Web Worker

**Status:** Proposto · 2026-12-10

## Contexto
As regras centrais (projeção de sessões, árvore e sequência de chamadas, métricas) precisam de testes rápidos e confiáveis. O acesso a arquivos depende de uma API de navegador difícil de simular. O processamento de históricos grandes não pode travar a interface (RNF10).

## Decisão
- Camadas `domain` (puro), `application` (casos de uso), `ports` (interfaces), `adapters` (implementações) e `ui` (React).
- Portas: `ProjectFolder` (listar, ler, escrever), `EventSource` (mapear eventos de uma ferramenta), `Storage` (IndexedDB), `Clock`.
- Adaptadores: `fs-access` (produção), `fs-memory` (testes e demonstração), `claude-code`, `indexeddb`.
- Leitura, parsing, projeção e avaliação rodam num Web Worker; a UI recebe snapshots e patches por mensagens tipadas.
- Fronteiras verificadas por lint.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Tudo em componentes React e hooks | Regras misturadas com interface; testes lentos |
| Sem worker | Risco de travar com centenas de sessões |
| MVC (Model-View-Controller) | Pensado para servidor com requisições HTTP; num SPA o React já faz View e boa parte do Controller. Coloca o acesso a arquivos dentro do Model, junto das regras, o que dificulta a pasta em memória nos testes (ADR-012), o processamento no worker e a troca da fonte de eventos (RNF27). Avaliado e descartado em 2026-12-10 |
| MVP (Model-View-Presenter) como arquitetura geral | Organiza só a apresentação; não isola domínio de I/O. Pode ser usado dentro de `ui/` (hooks de apresentação), sem substituir as camadas |

## Consequências
- (+) Domínio testado sem navegador; testes E2E usam a pasta em memória.
- (+) Trocar a fonte (outra ferramenta) ou a forma de leitura (observer) não toca no domínio.
- (−) Mais arquivos e uma camada de mensagens a manter.
