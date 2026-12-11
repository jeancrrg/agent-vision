# E4 Coleta

> Legenda: prioridade MoSCoW (M must, S should, C could) · tamanho P (até 1 dia), M (2 a 3 dias), G (4 a 5 dias) · definição de pronto em [`implementation-plan.md`](../refinements/implementation-plan.md) §8.7.

## US-12 Registrar execuções sem expor conteúdo
**Como** dev orquestrador, **quero** que cada sessão seja registrada sem prompts nem código, **para** acompanhar o time sem risco de vazamento.
Prioridade: M · Tamanho: G · RF14, RF16, RF17 · RN-03, RN-04, RN-07 · RNF01, RNF06, RNF11 · ADR-004, ADR-010

- **Dado** o monitoramento instalado, **quando** uso o Claude Code, **então** cada hook gera uma linha válida no contrato v1 em `.claude/agent-vision/events/<sessão>.jsonl`.
- **Dado** um payload com `prompt`, `last_assistant_message` ou `tool_input` completo, **então** a linha gravada não contém esses conteúdos (só os campos de RN-07).
- **Dado** um pedido gerado pelo próprio Claude Code, **então** ele é gravado com `auto: true`.
- **Dado** um `SubagentStop` sem tipo de agente, **então** ele é gravado, mas o app o descarta por não ter início correspondente.
- **Dado** um erro qualquer no coletor, **então** o Claude Code segue normalmente, nada aparece no terminal e o erro vai para `collector-errors.log`.
- **Dado** um evento sem cálculo de tokens, **então** o coletor termina em menos de 150 ms (p95).

## US-13 Tokens por agente
**Como** dev orquestrador, **quero** saber os tokens de cada agente e do orquestrador, **para** entender o custo do time.
Prioridade: M · Tamanho: M · RF15 · RN-08

- **Dado** um agente que terminou, **então** o evento `agent_stop` traz entrada, saída, leitura e escrita de cache, somando cada mensagem (`message.id`) do transcript uma única vez.
- **Dado** um `turn_stop`, **então** ele traz os tokens do orquestrador sem incluir os subagentes.
- **Dado** um transcript que não pôde ser lido em 3 s, **então** o evento traz `tokens: null` e `tokensPending: true`.
- **Dado** uma fixture de transcript, **então** o total calculado é igual ao total conferido manualmente.
