# Fase 0: relatório do spike

> 2026-12-10 · Status: **parcial** (falta Linux e P-04 em modo interativo)
> Ambiente: Windows 11, Claude Code 2.1.337, Node 22.13.0, modo não interativo (`claude -p`), modelo haiku.

## 1. Resultado por premissa

| Premissa | Resultado | Evidência |
|---|---|---|
| P-01 campos nos hooks | **Confirmada**, com ressalvas | `session_id` e `transcript_path` em todos; `agent_id` e `agent_type` em `SubagentStart` e `SubagentStop`; `agent_transcript_path` só no `SubagentStop` |
| P-02 chamador identificável | **Confirmada com alternativa** | `SubagentStart` não traz o chamador. `PreToolUse(Agent)` traz o `agent_id` de quem chama (ausente = orquestrador) e `PostToolUse(Agent)` traz o `agentId` do chamado em `tool_response` (`s4-nested`) |
| P-03 transcript completo no `SubagentStop` | **Confirmada** em transcripts pequenos | 7 chamadas: a soma de tokens da cópia feita dentro do hook é igual à do arquivo final |
| P-04 pasta não confiável | **Parcial** | Em `-p`, hooks rodaram numa cópia fora do repositório, nunca marcada como confiável. Modo interativo não testado |
| P-05 pedido automático | **Confirmada** em `-p` | `UserPromptSubmit` dispara com `prompt` iniciando em `<task-notification>`; o coletor marca `auto` pelo prefixo, sem gravar o texto |
| P-06 mesmo comando nos dois sistemas | **Windows confirmado com mudança**; Linux pendente | A forma `command` + `args` funcionou. A forma texto funcionou no Git Bash e não gravou nada com `shell: "powershell"`, onde `$CLAUDE_PROJECT_DIR` expande para vazio |

## 2. Achados que afetam o desenho

1. **Comando do hook:** usar a forma sem shell, `"command": "node", "args": ["${CLAUDE_PROJECT_DIR}/.agent-vision/collector.mjs", "<Hook>"]`. Sem Git Bash, o Claude Code usa PowerShell no Windows e a forma texto quebra. A versão mínima do Claude Code com `args` não foi determinada.
2. **`PostToolUse(Agent)` precisa ser registrado:** é o único vínculo direto entre a chamada (`tool_use_id`) e o agente. Em chamada em segundo plano chega logo após o início; em primeiro plano, só no fim. Ao vivo, a correlação continua sendo a fila por `agent_type` (arquitetura §3), corrigida quando o `PostToolUse` chega. Com duas chamadas simultâneas do mesmo tipo, o chamador provisório pode estar trocado até lá.
3. **Orquestrador:** com `"agent"` no `settings.json`, os eventos da sessão principal também trazem `agent_type`. O critério é a **ausência de `agent_id`**.
4. **Segundo plano é o padrão:** chamadas sem `run_in_background` rodaram em segundo plano (`s1`, `s4`). O `Stop` dispara com agentes ainda em execução (`background_tasks`), então `turn_stop` não significa que os agentes terminaram.
5. **`prompt_id`** vem nos eventos a partir do primeiro pedido e serve para agrupar por "Pedido N". Agentes mantêm o `prompt_id` do pedido que os chamou; a notificação automática cria um novo.
6. **Sessão interrompida à força** (`s5`): não há `SubagentStop`, `Stop` nem `SessionEnd`. O estado "sem sinal" (RN-05) é necessário. Interrupção com Ctrl+C não foi testada.
7. **Tokens:** o transcript repete `usage` em várias linhas da mesma mensagem; deduplicar por `message.id` (RN-08 atualizada).
8. **`agent-<id>.meta.json`** (ao lado do transcript) traz `toolUseId` e `parentAgentId`, mas não existe no momento do `SubagentStart` e é formato interno. Não depender dele.

## 3. Como reproduzir

```bash
cd sandbox
./run-scenarios.sh          # s1 a s5; no Windows, pelo Git Bash
node anonymize.mjs          # grava fixtures/hooks/<plataforma>/
```

O script remove `ANTHROPIC_API_KEY` do próprio ambiente para usar o login claude.ai e usa `--setting-sources project` para não carregar plugins e hooks do usuário.

| Cenário | Conteúdo | Fixture |
|---|---|---|
| s1 | sessão simples | `s1-simple.jsonl` |
| s2 | três agentes em paralelo | `s2-parallel.jsonl` |
| s3 | agente em segundo plano | `s3-background.jsonl` |
| s4 | subagente chamando subagente | `s4-nested.jsonl` |
| s5 | processo morto com agente ativo | `s5-interrupted.jsonl` |

## 4. Pendências para fechar a fase

- **Linux (P-06):** rodar `./run-scenarios.sh` numa distribuição com Node e Claude Code autenticado.
- **P-04 interativo:** copiar `sandbox/` para fora de qualquer pasta confiável, rodar `node make-settings.mjs` e `claude`, e ver o que é gravado em `.spike/manual/` antes e depois de aceitar a confiança.
- **P-05 interativo:** confirmar o prefixo `<task-notification>` numa sessão normal.
