# ADR-008: Fluxo esperado declarativo em `flow.json`

**Status:** Descartado · 2026-12-10 · Fluxo esperado e aderência saíram do MVP. O usuário acompanha visualmente se o orquestrador chamou os agentes certos. Mantido como base para quando o tema voltar.

## Contexto
Cada time tem seu próprio processo, e um projeto pode ter mais de um (ex.: feature e bug). O fluxo precisa ser compartilhável com quem usa o mesmo repositório e editável sem o app.

## Decisão
Arquivo `.agent-vision/flow.json`, versionado no git, com: orquestrador, lista de fluxos, e etapas ordenadas. Cada etapa tem agentes, regra (`all` ou `at_least_one`) e `required`. O app oferece um editor em formulário (lista ordenável de etapas), sem editor gráfico de grafo e sem IA.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Inferir o fluxo das instruções do orquestrador | Impreciso; exige IA |
| Grafo livre (DAG) com ramificações | Mais expressivo, mas difícil de editar e de explicar o veredito |
| Guardar o fluxo só no navegador | Não vai junto com o repositório |
| YAML | Menos previsível para edição pelo app; JSON é validado com o mesmo schema |

## Consequências
- (+) Veredito explicável etapa por etapa.
- (+) Etapas com vários agentes cobrem paralelismo e alternativas.
- (−) Fluxos com desvios condicionais ("se for front, chame X") só se expressam com `at_least_one` ou com fluxos separados.
