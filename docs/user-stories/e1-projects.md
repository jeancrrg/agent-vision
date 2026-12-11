# E1 Projetos

> Legenda: prioridade MoSCoW (M must, S should, C could) · tamanho P (até 1 dia), M (2 a 3 dias), G (4 a 5 dias) · definição de pronto em [`implementation-plan.md`](../refinements/implementation-plan.md) §8.7.

## US-01 Adicionar projeto
**Como** dev orquestrador, **quero** escolher a pasta `.claude` do meu projeto no navegador, **para** o app enxergar meu time de agentes.
Prioridade: M · Tamanho: M · RF01 · RN-14 · ADR-003, ADR-017

- **Dado** que estou na tela de projetos, **quando** clico em "Abrir escritório", escolho a pasta `.claude` e informo um nome, **então** o navegador pede permissão de leitura e escrita só para ela e o projeto aparece na lista com esse nome.
- **Dado** que escolho uma pasta que não se chama `.claude`, **então** o app a recusa, não lê nada dela e explica qual escolher.
- **Dado** que escolho a pasta `.claude` global do meu usuário, reconhecida por conter `.credentials.json`, `history.jsonl` ou `projects/`, **então** o app a recusa sem abrir o conteúdo, não pede escrita, não salva nada e explica que devo escolher a de dentro do projeto.
- **Dado** uma pasta `.claude` sem `agents/`, **quando** a escolho, **então** o app adiciona o projeto e avisa que nenhum agente foi encontrado, com instrução de onde criá-los.
- **Dado** uma pasta já adicionada, **quando** a escolho de novo, **então** o app abre o projeto existente em vez de duplicá-lo.
- **Dado** que cancelo o seletor ou nego a permissão, **então** nada é adicionado e nenhuma mensagem de erro aparece.

## US-02 Reabrir com um clique
**Como** dev orquestrador, **quero** que o app lembre meus projetos, **para** não escolher a pasta toda vez.
Prioridade: M · Tamanho: P · RF02

- **Dado** que adicionei projetos, **quando** reabro o app, **então** o último projeto aberto é carregado.
- **Dado** que o navegador perdeu a permissão, **quando** abro o projeto, **então** vejo o aviso "Acesso expirado" e o botão "Reautorizar"; um clique restaura o acesso sem escolher a pasta de novo.
- **Dado** que a pasta foi movida ou apagada, **quando** abro o projeto, **então** o app avisa e oferece escolher a pasta de novo ou remover o projeto.

## US-03 Gerenciar projetos
**Como** dev orquestrador, **quero** trocar, renomear e remover projetos, **para** organizar vários repositórios.
Prioridade: M · Tamanho: P · RF03

- **Dado** vários projetos, **quando** escolho outro na lista, **então** ele abre e o anterior para de ser lido.
- **Quando** dou um apelido, **então** ele aparece no lugar do nome da pasta em todas as telas.
- **Quando** removo um projeto, **então** o app pede confirmação, avisa que nenhum arquivo será apagado e o retira da lista.

## US-04 Navegador sem suporte
**Como** usuário, **quero** saber por que o app não funciona no meu navegador, **para** abrir no navegador certo.
Prioridade: M · Tamanho: P · RF04

- **Dado** um navegador sem `showDirectoryPicker`, **quando** abro o app, **então** vejo uma tela explicando que ele funciona em Chrome ou Edge no computador, sem nenhum botão quebrado.
