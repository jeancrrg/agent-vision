---
name: event-fixture
description: Use para criar JSONL sintético de eventos do contrato v1 para um cenário de teste.
---

# Fixture de eventos

Quem executa: `qa-engineer-agent`.

1. Ler o contrato em `docs/refinements/architecture.md` §3.
2. Escolher o cenário.
3. Escrever uma linha por evento, JSON compacto, `id` único, `time` crescente, só campos de RN-07.
4. Gravar em `fixtures/events/<cenario>.jsonl`.
5. Quando o schema existir em `src/contract`, validar a fixture contra ele.

## Cenários
| Cenário | Eventos essenciais | Prova |
|---|---|---|
| simples | `session_start`, `request`, `agent_call`, `agent_start`, `agent_link`, `agent_stop`, `turn_stop`, `session_end` | caminho feliz |
| paralelo | dois `agent_start` antes do primeiro `agent_stop` | marca "em paralelo" |
| segundo plano | `turn_stop` antes do `agent_stop` | sessão segue ativa (RN-02) |
| sem sinal | `agent_start` sem `agent_stop` | RN-05 |
| aninhado | `agent_call` com `callerId` | árvore (RF19) |
| automático | `request` com `auto: true` | RN-03 |
| defeituoso | linha truncada, `id` repetido, `v` desconhecido | RNF12, RN-11 |

## Exemplo
```json
{"v":1,"id":"01JF3K8Z6Q","time":"2026-12-10T14:03:22.118Z","source":"claude-code","collector":"1.0.0","session":"4ba0c1","event":"agent_stop","agentId":"a1fe","agentType":"backend","callerId":null,"description":"Criar endpoint de pedidos","model":"sonnet","tokens":{"input":1200,"output":3400,"cacheRead":68000,"cacheWrite":900}}
```

Dados sempre inventados. Payloads anonimizados dos hooks, em `fixtures/hooks/`, são entrada do coletor, não eventos do contrato.
