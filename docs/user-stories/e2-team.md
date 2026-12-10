# E2 Time

> Legenda: prioridade MoSCoW (M must, S should, C could) · tamanho P (até 1 dia), M (2 a 3 dias), G (4 a 5 dias) · definição de pronto em [`implementation-plan.md`](../refinements/implementation-plan.md) §8.7.

## US-05 Ver o time
**Como** dev orquestrador, **quero** ver todos os agentes do projeto, **para** entender o time de relance.
Prioridade: M · Tamanho: M · RF05, RF06 · RN-06, RN-12

- **Dado** um projeto com agentes em `.claude/agents/`, **quando** abro a aba Time, **então** vejo um cartão de destaque para o orquestrador e um cartão por agente com nome, descrição, modelo e ferramentas.
- **Quando** abro um agente, **então** vejo as instruções completas renderizadas em Markdown seguro, o caminho do arquivo e quantas vezes ele foi chamado nos últimos 30 dias.
- **Dado** um agente sem `name` no frontmatter, **então** ele aparece com o nome do arquivo.
- Cada agente tem cor e ícone fixos, iguais em todas as telas.

## US-06 Time sempre atualizado
**Como** dev orquestrador, **quero** que a tela mude quando eu editar um agente, **para** não recarregar a página.
Prioridade: M · Tamanho: P · RF07 · ADR-005

- **Dado** a aba Time aberta, **quando** crio, edito ou apago um arquivo em `.claude/agents/`, **então** a tela reflete a mudança em até 3 s.

## US-07 Agente com erro
**Como** dev orquestrador, **quero** ver quais arquivos de agente estão com problema, **para** corrigi-los.
Prioridade: S · Tamanho: P · RF08 · RN-12

- **Dado** um agente com frontmatter inválido, **então** ele aparece com o selo "Arquivo inválido" e o motivo (ex.: "YAML inválido na linha 3"), sem esconder os demais.

## US-08 Nome do orquestrador
**Como** dev orquestrador, **quero** dar um nome ao orquestrador do projeto, **para** reconhecê-lo nas telas como reconheço os outros agentes.
Prioridade: S · Tamanho: P · RF09 · RN-06

- **Dado** um projeto sem nome definido, **então** o orquestrador aparece como "Orquestrador".
- **Quando** edito o nome no cartão do orquestrador, **então** ele passa a aparecer com esse nome no Time, no Ao vivo e no Histórico, inclusive em sessões antigas.
- O nome fica salvo no navegador, por projeto; nenhum arquivo do projeto é alterado.
