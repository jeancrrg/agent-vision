---
name: event-fixture
description: Use para criar JSONL sintético de eventos do contrato v1 para um cenário de teste.
---

# Fixture de eventos

1. Ler o contrato em `docs/refinements/architecture.md` §3.
2. Cenários: simples, paralelo, segundo plano, sem sinal (sem `agent_stop`), subagente aninhado (`callerId`), pedido automático (`auto: true`).
3. Uma linha por evento; `id` único; `time` crescente; só campos de RN-07.
4. Gravar em `fixtures/events/<cenario>.jsonl`. Payloads reais anonimizados dos hooks estão em `fixtures/hooks/`.
