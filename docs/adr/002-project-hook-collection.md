# ADR-002: Coleta por hooks gravando no projeto

**Status:** Aceito · 2026-12-10

## Contexto
O Claude Code grava transcripts em `~/.claude/projects`, mas o Chrome bloqueia a seleção dessa pasta (teste de 2026-12-09). O app precisa de um registro das execuções num lugar que o navegador consiga ler. O Claude Code oferece hooks de ciclo de vida (`SessionStart`, `UserPromptSubmit`, `PreToolUse`, `SubagentStart`, `SubagentStop`, `Stop`, `SessionEnd`) que executam um comando com um JSON na entrada padrão.

## Decisão
Registrar hooks em `.claude/settings.json` do projeto que executam um coletor (`.agent-vision/collector.mjs`). O coletor grava eventos em `.agent-vision/events/<sessão>.jsonl`, dentro da pasta do projeto que o usuário já autorizou no app.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Ler `~/.claude/projects` pelo navegador | Bloqueado pelo Chrome |
| Pedir ao usuário que copie os transcripts | Manual, sem ao vivo |
| Conector local (processo que envia dados ao site) | Precisa ficar rodando; abre canal de rede |
| OpenTelemetry do Claude Code para um coletor | Exige serviço receptor; não cobre bem a árvore de subagentes |

## Consequências
- (+) Uma única pasta autorizada dá acesso a agentes e eventos.
- (+) Funciona offline e sem processo extra.
- (−) Só registra sessões iniciadas depois da instalação.
- (−) Depende do formato dos payloads dos hooks; mudanças do Claude Code ficam isoladas no adaptador `claude-code` do coletor.
- (−) O app precisa escrever em `settings.json` com cuidado (RN-09, RNF13, RNF14).

## Revisão após a Fase 0 (2026-12-10)
Detalhes em [`phase-0-spike-report.md`](../refinements/phase-0-spike-report.md).
- Registrar também `PostToolUse` (matcher `Agent`): é o vínculo direto entre chamada e agente, porque `SubagentStart` não traz o chamador (P-02).
- Registrar o comando na forma `command` + `args`, sem shell: a forma com `$CLAUDE_PROJECT_DIR` em texto falha no PowerShell (P-06).

## Revisão (2026-12-10)
Por [ADR-017](017-claude-folder-access.md), o coletor e os eventos passam de `.agent-vision/` para `.claude/agent-vision/`.
