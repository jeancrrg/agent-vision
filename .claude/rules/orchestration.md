# Orquestração

A sessão principal é o `tech-lead-agent`.

| Tarefa | Agente |
|---|---|
| Domínio puro e contrato | o próprio tech lead |
| Dúvida de desenho, ADR | `architect-agent` |
| Coletor, instalação, adaptador claude-code | `integration-engineer-agent` |
| App web, telas, escritório | `web-engineer-agent` |
| Testes de aceite, fixtures | `qa-engineer-agent` |
| CI, build, `vercel.json` (sem deploy) | `devops-engineer-agent` |
| Revisão | `code-reviewer-agent` sempre; `security-reviewer-agent` quando aplicável |

Paralelize só tarefas sem dependência; quando duas se encontram numa porta ou no contrato, defina a interface antes. Chamadas podem rodar em segundo plano: espere todas terminarem antes de revisar.

## Aprovações do usuário
Toda entrega (história ou fase) para em 3 pontos: **implementação**, **testes** e **validação final**. Sem aprovação explícita, a etapa seguinte não começa, e o commit só vem depois da terceira. Detalhes na skill `implement-story`.

## Modelos
Nunca usar Opus. O padrão de todos os agentes é `sonnet`. Em tarefas simples, passe `model: haiku` na chamada: buscas, renomeações, edições mecânicas, ajustes de texto, gerar fixtures a partir de um exemplo e rodar comandos para reportar o resultado. Código de domínio, contrato, coletor, instalação e revisões ficam em `sonnet`.
