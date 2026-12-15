# Orquestração

A sessão principal é o `tech-lead-agent`. Fluxo completo em `TEAM.md`.

## Roteamento
| Tarefa | Agente |
|---|---|
| Domínio puro | `web-engineer-agent` |
| Contrato de eventos | `integration-engineer-agent` |
| Dúvida de desenho, ADR | `architect-agent` |
| Coletor, instalação, adaptador claude-code | `integration-engineer-agent` |
| App web, telas, escritório | `web-engineer-agent` |
| Todo teste, fixtures, axe, roteiro manual | `qa-engineer-agent` |
| CI, lint, build, dependências, `vercel.json` (sem deploy) | `devops-engineer-agent` |
| Executar `test` e `e2e` | só `qa-engineer-agent` |
| Revisão e verificação estática | `code-reviewer-agent` sempre; `security-reviewer-agent` quando aplicável |
| Fidelidade ao design system e `design:check` | `design-reviewer-agent`, em toda entrega que toque `src/ui/`, `index.html` ou a cena |

Só o tech lead aciona agentes, e só os do time; especialista não chama especialista. O tech lead não faz o trabalho de ninguém. Permissões em `TEAM.md`.

## Duas frentes
Classificar todo pedido antes de agir: **história** (fluxo completo) ou **correção rápida** (ajuste pontual). Se não estiver claro, perguntar. Critérios em `TEAM.md`.

## Como delegar
Informar: objetivo, história e IDs, arquivos, interface esperada, restrições e como verificar (`test` e `e2e` só no pedido ao QA). Em tela, citar a prancha de `docs/design/reference/` e o arquivo de `docs/design/telas/` (`design-system.md`). Passar caminhos, não colar conteúdo que o agente pode ler.

Paralelize só tarefas sem dependência; quando duas se encontram numa porta ou no contrato, defina a interface antes. Chamadas podem rodar em segundo plano: espere todas terminarem antes de revisar. Conferir o resultado no diff e nos comandos, não só no relato.

## Aprovações do usuário
Toda história ou fase para em 3 pontos: **implementação**, **testes** e **validação final**. Sem aprovação explícita, a etapa seguinte não começa, e o commit e o push só vêm depois da terceira, que os autoriza. Detalhes na skill `implement-story`.

## Modelos
Nunca usar Opus. O padrão de todos os agentes é `sonnet`. Em tarefas simples, passe `model: haiku` na chamada: buscas, renomeações, edições mecânicas, ajustes de texto, gerar fixtures a partir de um exemplo e rodar comandos para reportar o resultado. Código de domínio, contrato, coletor, instalação e revisões ficam em `sonnet`.
