---
paths:
  - "src/collector/**"
---

# Coletor

Dono do código: `integration-engineer-agent`. Dono dos testes: `qa-engineer-agent`. Roda dentro do projeto do usuário a cada hook: falha silenciosa e barata.

## Invariantes
- Escreve **somente** em `.claude/agent-vision/` (RN-14). A única leitura fora é a do transcript indicado pelo hook, para tokens (ADR-017, autorizada pelo usuário): só o caminho recebido do hook, só `.jsonl` sob `~/.claude/projects/`, sem gravar conteúdo.
- Zero dependências de execução, um único `collector.mjs` ESM para Node 18+ (ADR-013, RNF18).
- Sai **sempre** com código 0, sem saída padrão, timeout de 5 s (RNF11).
- Erros em `.claude/agent-vision/collector-errors.log`, limitado a 1 MB.
- Grava só os campos de RN-07; descrição cortada em 200 caracteres; linha menor que 4 KB.
- Uma única escrita em append por evento.
- p95 < 150 ms sem tokens e < 1 s com tokens (RNF06). Cálculo acima de 3 s grava `tokens: null` e `tokensPending: true`.
- Tipos do contrato podem ser importados; nada de runtime externo no arquivo gerado.

## Pipeline
stdin → parse → normalizar (adaptador `claude-code`) → filtrar campos → tokens (`agent_stop`, `turn_stop`) → serializar → append → exit 0.

## Hooks (arquitetura §2.1)
`SessionStart`, `UserPromptSubmit`, `PreToolUse(Agent)`, `PostToolUse(Agent)`, `SubagentStart`, `SubagentStop`, `Stop`, `SessionEnd`.

Comando sem shell: `"command": "node"`, `"args": ["${CLAUDE_PROJECT_DIR}/.claude/agent-vision/collector.mjs", "<Hook>"]`, `timeout: 5`.

## Fatos confirmados na Fase 0
- Orquestrador é identificado pela **ausência de `agent_id`**, não pelo `agent_type`.
- `SubagentStart` não traz o chamador; `PostToolUse(Agent)` é o vínculo direto.
- Segundo plano é o padrão; `turn_stop` não significa que os agentes terminaram.
- Pedido automático começa com `<task-notification>`; marcar `auto` sem gravar o texto.
- Tokens: o transcript repete `usage`; deduplicar por `message.id` (RN-08).
- Não depender de `agent-<id>.meta.json`.
- Pendente: Linux (P-06) e P-04/P-05 em modo interativo.
