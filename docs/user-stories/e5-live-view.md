# E5 Ao vivo

> Legenda: prioridade MoSCoW (M must, S should, C could) · tamanho P (até 1 dia), M (2 a 3 dias), G (4 a 5 dias) · definição de pronto em [`implementation-plan.md`](../refinements/implementation-plan.md) §8.7.

## US-14 Árvore de chamadas
**Como** dev orquestrador, **quero** ver quais agentes estão trabalhando e quem chamou quem, **para** acompanhar o time sem ler o terminal.
Prioridade: M · Tamanho: G · RF18, RF19 · RN-01, RN-02, RN-06 · RNF07

- **Dado** uma sessão em andamento, **quando** abro a aba Ao vivo, **então** vejo a árvore com o orquestrador na raiz e os agentes que ele chamou (e os que eles chamaram) como filhos.
- **Quando** um agente começa, **então** ele aparece como "ativo" com a descrição da tarefa e o tempo correndo, em até 3 s.
- **Quando** um agente termina, **então** ele muda para "concluído" com a duração final.
- **Dado** agentes em paralelo, **então** todos aparecem ativos ao mesmo tempo.
- **Dado** um `turn_stop` com agente em segundo plano ainda ativo, **então** a sessão continua em andamento.
- **Dado** várias sessões ativas, **então** posso alternar entre elas.

## US-15 Sequência de chamadas do orquestrador
**Como** dev orquestrador, **quero** ver em ordem quais agentes o orquestrador chamou para cada pedido, **para** eu mesmo conferir se ele seguiu o processo que espero do time.
Prioridade: M · Tamanho: M · RF20 · RN-03

- **Dado** uma sessão, **então** vejo uma lista numerada das chamadas em ordem de início, agrupada pelo pedido que as originou ("Pedido 1, 14:02"), com agente (cor e ícone), descrição, chamador, estado e duração.
- **Dado** chamadas que começaram juntas (paralelas), **então** aparecem empilhadas na lista, uma por linha, cada uma com a tag "em paralelo", sem grade lado a lado nem contêiner de grupo.
- **Dado** o mesmo agente chamado mais de uma vez, **então** cada chamada aparece na sua posição, com o número da vez ("2ª chamada").
- **Dado** um pedido automático, **então** o grupo aparece discreto com o rótulo "automático".
- Ao lado da sequência há a lista dos agentes do time ainda não chamados na sessão, para o usuário notar ausências.

## US-16 Tokens ao vivo
**Como** dev orquestrador, **quero** ver os tokens de cada chamada assim que ela termina, **para** perceber custos fora do normal.
Prioridade: M · Tamanho: P · RF21 · RN-08

- **Quando** uma chamada termina, **então** os tokens dela aparecem na árvore e na sequência, e o total da sessão é atualizado.
- **Dado** `tokens: null`, **então** a chamada mostra "tokens indisponíveis".

## US-17 Agente sem sinal
**Como** dev orquestrador, **quero** saber quando um agente parou de responder, **para** não confundir com trabalho em andamento.
Prioridade: M · Tamanho: P · RF22 · RN-05

- **Dado** uma chamada sem término e 15 minutos sem eventos da sessão, **então** ela aparece como "sem sinal", com ícone e texto (não só cor).
- **Dado** que o término chega depois, **então** a chamada volta a "concluída".

## US-23 Escritório virtual
**Como** dev orquestrador, **quero** ver o time como robôs num escritório, **para** entender num olhar quem está trabalhando.
Prioridade: M · Tamanho: G · RF29, RF31 · RN-05, RN-06 · RNF20, RNF21, RNF30

- **Dado** um projeto com agentes, **quando** abro a aba Ao vivo, **então** vejo o orquestrador (maior e dourado) e um robô por agente, com a mesma aparência a cada abertura.
- **Dado** um agente nunca chamado na sessão, **então** ele aparece na copa; **dado** um agente ativo, **então** ele aparece trabalhando.
- **Dado** um agente sem sinal, **então** o robô aparece desligado com ícone e texto "sem sinal".
- **Quando** seleciono um robô, **então** o mesmo agente é destacado na árvore e na sequência, e vice-versa.
- **Dado** um leitor de tela, **então** todo estado da cena está disponível nos painéis em DOM.

## US-24 Delegação visível
**Como** dev orquestrador, **quero** ver o momento em que um agente chama outro, **para** acompanhar a delegação sem ler listas.
Prioridade: M · Tamanho: G · RF30 · RN-04 · RNF07, RNF30

- **Quando** uma chamada começa, **então** o robô chamado vai até a mesa de reunião, recebe um balão com a descrição e volta à baia.
- **Enquanto** a chamada dura, **então** há uma linha do chamador até o chamado, inclusive entre subagentes, e uma etiqueta com estado e tempo.
- **Quando** a chamada termina, **então** a linha some e o robô volta à copa.
- **Dado** chamadas paralelas, **então** os robôs se sentam juntos à mesa.
- **Dado** `prefers-reduced-motion`, **então** o robô muda de posição sem animação de caminhada.
