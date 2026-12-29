# E3 Monitoramento

> Legenda: prioridade MoSCoW (M must, S should, C could) · tamanho P (até 1 dia), M (2 a 3 dias), G (4 a 5 dias) · definição de pronto em [`implementation-plan.md`](../refinements/implementation-plan.md) §8.7.

## US-09 Instalar monitoramento
**Como** dev orquestrador, **quero** instalar o monitoramento pelo app, **para** não editar arquivos de configuração à mão.
Prioridade: M · Tamanho: G · RF10, RF11 · RN-09, RN-10 · RNF13, RNF14 · ADR-002

- **Dado** um projeto sem monitoramento, **quando** abro a tela Monitoramento pelo link "Configurar monitoramento" do cartão do projeto, **então** vejo o estado "Não instalado" e o botão "Instalar".
- **Quando** clico em "Instalar", **então** vejo uma prévia com: diferença do `settings.json` (só linhas acrescentadas), arquivos que serão criados e linhas sugeridas para `.claude/agent-vision/.gitignore` (marcadas por padrão, desmarcáveis).
- **Quando** confirmo, **então** o app grava o backup `.claude/agent-vision/settings.json.agent-vision.bak`, acrescenta os hooks, cria `.claude/agent-vision/collector.mjs` e `events/` e mostra "Instalado: a próxima sessão do Claude Code já será registrada".
- **Dado** um `settings.json` com hooks de outras ferramentas, **então** depois da instalação eles continuam idênticos.
- **Dado** um `settings.json` com JSON inválido, **então** a instalação é bloqueada com o erro e a linha, e nada é gravado.
- **Dado** que o `settings.json` mudou entre a prévia e a confirmação, **então** a instalação é cancelada e a prévia é refeita.
- **Dado** que já está instalado, **quando** instalo de novo, **então** nenhuma entrada é duplicada.

## US-10 Atualizar o coletor
**Como** dev orquestrador, **quero** ser avisado quando o coletor do projeto estiver velho, **para** manter os dados corretos.
Prioridade: S · Tamanho: P · RF12 · ADR-013

- **Dado** um `collector.mjs` com versão menor que a do app, **então** o estado é "Desatualizado" e há o botão "Atualizar", com prévia do que muda.

## US-11 Remover monitoramento
**Como** dev orquestrador, **quero** desinstalar o monitoramento, **para** deixar o projeto como estava.
Prioridade: M · Tamanho: M · RF13 · RN-09

- **Quando** clico em "Remover", **então** vejo a prévia e a opção "Apagar também o histórico de execuções" (desmarcada por padrão).
- **Quando** confirmo, **então** só as entradas de hook do agent-vision são removidas; hooks de terceiros e outras configurações continuam idênticos.
- **Dado** que escolhi manter o histórico, **então** `events/` continua na pasta.
