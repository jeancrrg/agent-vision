# E6 Histórico e análise

> Legenda: prioridade MoSCoW (M must, S should, C could) · tamanho P (até 1 dia), M (2 a 3 dias), G (4 a 5 dias) · definição de pronto em [`implementation-plan.md`](../refinements/implementation-plan.md) §8.7.

## ~~US-18 Consultar execuções anteriores~~
> **Descartada em 2026-12-15 (plano 3.1):** sem prancha no design system.
**Como** dev orquestrador, **quero** rever sessões passadas, **para** comparar como o time trabalhou.
Prioridade: M · Tamanho: G · RF23, RF24 · RNF08

- **Quando** abro o Histórico, **então** vejo as sessões da mais recente para a mais antiga com data, duração, número de pedidos, agentes chamados e tokens.
- **Quando** filtro por período ou por agente chamado, **então** a lista mostra só as sessões correspondentes e o filtro fica na URL.
- **Quando** abro uma sessão, **então** vejo a linha do tempo (uma faixa por agente, com pedidos como marcos), a árvore e a sequência de chamadas e os tokens por agente.
- **Dado** 500 sessões, **então** a lista aparece em menos de 2 s com cache.

## US-19 Resumo do time
**Como** dev orquestrador, **quero** um resumo do uso do time num período, **para** identificar agentes ociosos e agentes caros.
Prioridade: S · Tamanho: M · RF25

- **Quando** abro o Resumo e escolho um período, **então** vejo: chamadas e tokens por agente (mais e menos usados), média de chamadas por sessão e agentes do time nunca chamados.

## ~~US-20 Limpar histórico~~
> **Descartada em 2026-12-15 (plano 3.1):** sem prancha no design system.
**Como** dev orquestrador, **quero** apagar sessões antigas, **para** controlar o tamanho da pasta.
Prioridade: C · Tamanho: P · RF26 · RN-13

- **Quando** escolho uma data e confirmo, **então** os arquivos de sessões encerradas antes dela são apagados e o cache é atualizado. Sessões ativas nunca são apagadas.
