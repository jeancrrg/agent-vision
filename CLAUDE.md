# agent-vision

App web local que mostra um time de agentes do Claude Code trabalhando: escritório virtual em pixel art, árvore e sequência de chamadas, tokens e histórico. Sem backend; um coletor Node.js sem dependências grava eventos na pasta do projeto monitorado.

## Como trabalhar aqui
A sessão principal roda como `tech-lead-agent` (definido em `.claude/settings.json`). Ele delega para os agentes de `.claude/agents/`. Fluxo por história: skill `implement-story`.

Modelos: `sonnet` por padrão e `haiku` em tarefas simples. Nunca Opus.

## Onde está cada coisa
- Requisitos e regras de negócio: `docs/refinements/requirements.md`
- Arquitetura e contrato de eventos: `docs/refinements/architecture.md`
- Plano e fases: `docs/refinements/implementation-plan.md`
- Decisões: `docs/adr/` · Histórias: `docs/user-stories/` · Design: `docs/design/`
- Regras do projeto: `.claude/rules/`

`sandbox/` é o time sintético do spike e de testes manuais; não faz parte do produto.
