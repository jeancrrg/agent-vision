# ADR-009: Motor de aderência como função pura

**Status:** Descartado · 2026-12-10 · Fluxo esperado e aderência saíram do MVP. O usuário acompanha visualmente se o orquestrador chamou os agentes certos. Mantido como base para quando o tema voltar.

## Contexto
O veredito é o principal valor do produto. Precisa ser determinístico, explicável e testado exaustivamente, inclusive para sessões em andamento.

## Decisão
`evaluate(session, flow, agents) → Verdict` é uma função pura no domínio, sem relógio implícito (o "agora" chega pela sessão projetada). Implementada com TDD a partir de uma tabela de casos derivada das regras regras de aderência RN-08 a RN-11 da versão 2.0 dos requisitos (removidas na 2.1). Cada violação traz evidências (ids das chamadas e horários) para a interface explicar o motivo.

## Alternativas consideradas
- Avaliar dentro dos componentes: difícil de testar e de reaproveitar no resumo.
- Regras configuráveis por expressão: flexível demais para o MVP.

## Consequências
- (+) O mesmo motor serve ao ao vivo, ao histórico e ao resumo.
- (+) Novas regras entram como novos casos de teste.
- (−) Mudar uma regra muda vereditos antigos (recalculados); aceitável, pois o histórico guarda eventos e não vereditos.
