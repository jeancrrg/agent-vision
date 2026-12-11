---
paths:
  - "src/domain/**"
  - "src/contract/**"
---

# Domínio

Donos: testes, `qa-engineer-agent`; código de `domain/`, `web-engineer-agent`; código de `contract/`, `integration-engineer-agent`.

## Ciclo
1. O dono do código implementa a regra.
2. Depois da aprovação da implementação, o `qa-engineer-agent` escreve os testes, com a descrição no padrão de `testing.md`.
3. Teste que falha volta ao dono do código.
4. Refatorar com os testes verdes.

## Funções centrais (arquitetura §4.2)
| Função | Faz | Regras |
|---|---|---|
| `projectSession(events, now)` | reconstrói a sessão | RN-01 a RN-05, RNF12 |
| `callSequence(session)` | chamadas por início, agrupadas por pedido | RF20, RN-03 |
| `callTree(session)` | quem chamou quem, orquestrador na raiz | RF19 |
| `summarize(sessions, agents, period)` | uso e tokens por agente | RF25 |

Funções puras: sem I/O, sem mutar a entrada, relógio por parâmetro.

## Casos que sempre têm teste
Linha incompleta ou inválida, evento duplicado por `id`, evento fora de ordem, versão desconhecida (RN-11), chamadas paralelas do mesmo tipo, subagente aninhado, `agent_stop` sem início (RN-04), 15 min sem sinal (RN-05), 30 min de inatividade (RN-02), `tokens: null`.

## Contrato (ADR-004, RNF26)
- Uma linha JSON por evento; `v`, `id` (ULID), `time`, `source`, `collector`, `session`, `event` obrigatórios.
- Eventos: `session_start`, `request`, `agent_call`, `agent_link`, `agent_start`, `agent_stop`, `turn_stop`, `session_end`.
- Campos limitados à RN-07.
- Campo novo opcional não muda a versão; remover ou mudar sentido exige versão maior e ADR.

## Cobertura (RNF24)
Domínio ≥ 90% das linhas; projeção de sessões com 100% dos ramos. O limite do Vitest casa com arquivos `projectSession*` ou `project-session*`.
