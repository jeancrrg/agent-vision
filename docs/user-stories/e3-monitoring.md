# E3 Monitoramento

> Legenda: prioridade MoSCoW (M must, S should, C could) · tamanho P (até 1 dia), M (2 a 3 dias), G (4 a 5 dias) · definição de pronto em [`implementation-plan.md`](../refinements/implementation-plan.md) §8.7.

## US-09 Instalar monitoramento
**Como** dev orquestrador, **quero** instalar o monitoramento pelo app, **para** não editar arquivos de configuração à mão.
Prioridade: M · Tamanho: G · RF10, RF11 · RN-09, RN-10 · RNF13, RNF14 · ADR-002

- **Dado** que escolhi a pasta raiz (US-01), **então** vejo a prévia com as linhas acrescentadas em `.claude/settings.local.json` e os arquivos a criar ou alterar.
- **Quando** confirmo em "Configurar", **então** o app cria `agent-vision/.gitignore` e `collector.mjs`, acrescenta os hooks e a regra `Edit(/agent-vision/**)` e avisa que sessões já abertas não são registradas.
- **Dado** um `settings.local.json` existente, **então** o app faz uma cópia em `agent-vision/settings.local.json.bak` e a apaga depois de conferir a gravação.
- **Dado** um `settings.local.json` com hooks de outras ferramentas, **então** depois da instalação eles continuam idênticos.
- **Dado** um `settings.local.json` com JSON inválido, **então** a instalação é bloqueada com o erro e a linha, e nada é gravado.
- **Dado** que o `settings.local.json` mudou entre a prévia e a confirmação, **então** nada é sobrescrito e a prévia é refeita.
- **Dado** que já está instalado, **quando** instalo de novo, **então** nenhuma entrada é duplicada.

## US-10 Atualizar o coletor
**Como** dev orquestrador, **quero** ser avisado quando o coletor do projeto estiver velho, **para** manter os dados corretos.
Prioridade: S · Tamanho: P · RF12 · ADR-013

- **Dado** um `collector.mjs` diferente do atual, **então** a tela Configuração avisa e oferece "Atualizar coletor" (ou "Restaurar coletor", se sumiu ou foi alterado), com confirmação e sem pedir a raiz.

## US-11 Remover monitoramento
**Como** dev orquestrador, **quero** desinstalar o monitoramento, **para** deixar o projeto como estava.
Prioridade: M · Tamanho: M · RF13 · RN-09

- **Quando** clico em "Remover" na tela Configuração e escolho a pasta raiz, **então** vejo a prévia e a opção "Manter histórico" (marcada por padrão).
- **Quando** confirmo, **então** só as entradas de hook e a regra do agent-vision são removidas; hooks de terceiros e outras configurações continuam idênticos.
- **Dado** que escolhi manter o histórico, **então** `events/` continua na pasta.
- **Dado** que apago o histórico e há arquivos que não são do site em `agent-vision/`, **então** eles e a pasta continuam.
