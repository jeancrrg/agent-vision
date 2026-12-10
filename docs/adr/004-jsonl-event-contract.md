# ADR-004: Contrato de eventos neutro em JSONL versionado

**Status:** Aceito · 2026-12-10

## Contexto
O coletor e o app evoluem separadamente: um projeto pode ter um coletor antigo e o app novo. No futuro, outras ferramentas (Copilot, Codex) devem gerar os mesmos eventos. Subagentes em paralelo escrevem ao mesmo tempo.

## Decisão
- Um arquivo JSONL por sessão, só com acréscimos (append-only), uma linha por evento.
- Contrato próprio e neutro (não é o payload do Claude Code), descrito em [`docs/refinements/architecture.md`](../refinements/architecture.md) §3 e em `src/contract`.
- Campo `v` com a versão maior; campos novos e opcionais não mudam a versão; remover ou mudar o sentido de um campo exige nova versão maior.
- Campo `id` (ULID) para deduplicar; campo `source` para a ferramenta de origem.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Gravar o payload bruto do hook | Contém prompts (viola ADR-010) e prende o app ao formato do Claude Code |
| Um arquivo único para tudo | Mais disputa de escrita; leitura incremental pior |
| SQLite no projeto | O navegador não grava SQLite com segurança junto com o coletor; dependência no coletor |

## Consequências
- (+) Leitura incremental simples (offset por arquivo).
- (+) Novas fontes entram com um novo adaptador, sem mudar o domínio.
- (−) Arquivos crescem sem limite; mitigado por RF26 e por sessões curtas.
- (−) Escritas concorrentes podem intercalar linhas em casos extremos; o leitor descarta linhas inválidas e conta no diagnóstico.
## Revisão (2026-12-10)
Por [ADR-018](018-single-npm-project.md), o contrato passa de `src/contract` para `src/contract`.
