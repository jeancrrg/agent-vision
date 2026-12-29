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

## US-25 Cor do agente
**Como** dev orquestrador, **quero** escolher a cor de cada agente, **para** reconhecê-lo do meu jeito na cena, no feed e nos gráficos.
Prioridade: S · Tamanho: P · RF32 · ADR-011

- **Dado** um agente sem escolha, **então** a cor vem do nome (`src/ui/tokens/agents.ts`) e nunca repete a de outro agente do time.
- **Quando** abro o agente na aba Time, **então** vejo o seletor de 12 cores com a atual marcada (✓) e as já usadas por outros agentes apagadas, com ✕ e "em uso por <agente>", sem poder escolhê-las.
- **Quando** escolho outra cor, **então** o robô, o avatar, o feed e as barras do Resumo usam a nova cor, neste projeto.
- A escolha fica no navegador, por projeto; o arquivo do agente não muda.

## US-26 Instruções do agente
**Como** dev orquestrador, **quero** ler e editar as instruções de um agente no app, **para** ajustar o time sem sair da tela.
Prioridade: S · Tamanho: M · RF33 · RNF04 · ADR-021

- **Quando** abro o agente na aba Time, **então** vejo as instruções do arquivo, o caminho `.claude/agents/<nome>.md` e o botão *Editar*.
- **Quando** edito e clico em *Salvar* ou aperto `Ctrl+S`, **então** o texto é gravado no arquivo; **quando** clico em *Descartar* ou aperto `Esc`, **então** nada é gravado.
- **Dado** que o arquivo mudou no disco durante a edição, **quando** salvo, **então** nada é sobrescrito e vejo o estado "Conflito de edição" com *Recarregar do disco*.
- **Dado** que a pasta perdeu a permissão de escrita, **então** o campo fica apagado, com o aviso e *Reautorizar*.
- Nenhum outro arquivo é escrito; o nome do arquivo não sai de `.claude/agents/` (RNF31).
