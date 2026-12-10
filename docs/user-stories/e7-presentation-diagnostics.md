# E7 Apresentação e diagnóstico

> Legenda: prioridade MoSCoW (M must, S should, C could) · tamanho P (até 1 dia), M (2 a 3 dias), G (4 a 5 dias) · definição de pronto em [`implementation-plan.md`](../refinements/implementation-plan.md) §8.7.

## US-21 Modo apresentação
**Como** espectador de uma demonstração, **quero** uma tela limpa e legível, **para** entender o time e a execução sem detalhes técnicos.
Prioridade: C · Tamanho: M · RF27 · RNF22

- **Quando** o dev ativa o modo apresentação, **então** a tela entra em tela cheia, esconde menus, caminhos e diagnóstico, e aumenta fontes e espaçamento.
- O modo funciona em Time, Ao vivo e detalhe da sessão; `Esc` sai do modo.

## US-22 Diagnóstico
**Como** dev orquestrador, **quero** ver se a coleta está funcionando, **para** resolver problemas sozinho.
Prioridade: S · Tamanho: P · RF28 · RN-11

- **Quando** abro o diagnóstico, **então** vejo: versão do coletor e do app, horário do último evento recebido, número de linhas descartadas, eventos de versão desconhecida e as últimas linhas de `collector-errors.log`.
- **Dado** que o monitoramento está instalado mas nenhum evento chegou depois de iniciar uma sessão, **então** o app sugere as causas prováveis (pasta não confiável no Claude Code, `node` fora do PATH).
