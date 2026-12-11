---
paths:
  - "src/**"
---

# Arquitetura

Hexagonal com Web Worker (ADR-006, `docs/refinements/architecture.md` §4).

Os caminhos de `ProjectFolder` são relativos à pasta `.claude` do projeto (ADR-017): `agents/`, `settings.json`, `agent-vision/`.

## Camadas
| Camada | Conteúdo | Pode importar |
|---|---|---|
| `domain/` | entidades, projeção de sessões, métricas; puro | `domain`, `contract` |
| `ports/` | `ProjectFolder`, `EventSource`, `Storage`, `Clock` | `ports`, `domain`, `contract` |
| `application/` | casos de uso; `install/` mescla o `settings.json`; `live/` lê os eventos de forma incremental (ADR-019) | `application`, `domain`, `ports`, `contract` |
| `adapters/<nome>/` | `fs-access`, `fs-memory`, `claude-code`, `indexeddb`, `live-worker` | `ports`, `domain`, `contract`, o próprio adaptador |
| `worker/` | ciclo de leitura e entrada do Web Worker; o protocolo de mensagens fica em `ports/` | `worker`, `application`, `domain`, `ports`, `adapters`, `contract` |
| `ui/` | kit, theme, texts, viz (SVG), scene (Canvas), screens | `ui`, `application`, `domain`; `worker` só tipos |
| `main.tsx` | composição | todas |

Testes de `application`, `worker` e `ui` podem importar `adapters` e `ports` para montar a pasta em memória. As fronteiras são verificadas por `eslint-plugin-boundaries`; erro de lint aqui se corrige no desenho, não na configuração.

## Domínio puro (RNF25)
Proibido: React, Zustand, Router, `node:*`, `window`, `document`, `navigator`, storage, `fetch`, `WebSocket`, `setTimeout`, `setInterval`. O "agora" chega por parâmetro.

## Fluxo de dados
- O worker é a fonte de verdade dos dados derivados; o store só recebe snapshots e patches.
- Leitura a cada 2 s com a aba visível, só os bytes após o offset salvo (ADR-005, RNF09).
- Seleções e filtros vão na URL; rotas em hash (ADR-007).
- A cena do escritório só lê o store, sem regra de negócio, e todo estado dela existe em DOM (ADR-016, RNF30).
- Toda escrita no projeto passa por um único serviço com lista de caminhos permitidos (RNF04).

Mudar camada, porta ou protocolo exige o `architect-agent` e atualização de `architecture.md`.
