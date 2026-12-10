# ADR-014: Sessão como unidade de execução

**Status:** Proposto · 2026-12-10

## Contexto
O histórico, a linha do tempo e os totais de tokens precisam de uma unidade de agrupamento. Opções: cada pedido do usuário ou a sessão inteira do Claude Code. O hook não informa quando uma "tarefa" começa ou termina, e pedidos de continuação ("pode seguir", "corrija isso") fazem parte do mesmo trabalho.

## Decisão
A unidade de execução é a **sessão** (`session_id`). Os pedidos aparecem dentro dela como marcos na linha do tempo e como grupos na sequência de chamadas.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Pedido do usuário como unidade | Fragmenta o trabalho; pedidos de continuação viram "execuções" sem sentido |
| Tarefa marcada manualmente | Trabalho extra a cada execução |
| Tarefa inferida por IA | Fora do escopo (sem IA no app) |

## Consequências
- (+) Corresponde ao que o usuário vê no terminal.
- (+) Agrupar por pedido continua possível dentro da sessão.
- (−) Uma sessão longa com várias tarefas diferentes fica numa entrada só do histórico. Recomendação ao usuário: uma sessão por tarefa.
