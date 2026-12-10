# ADR-012: Estratégia de testes

**Status:** Proposto · 2026-12-10

## Decisão
| Nível | Ferramenta | Escopo | Meta |
|---|---|---|---|
| Unidade (domínio) | Vitest | Projeção de sessões, árvore, sequência, métricas. TDD | ≥ 90% linhas; 100% ramos na projeção |
| Unidade (coletor) | Vitest | Normalização, filtro de campos, tokens, escrita | Payloads reais anonimizados como fixtures |
| Contrato | Vitest + Zod | Toda fixture de evento valida contra o schema; coletor gera eventos válidos | Bloqueia o CI |
| Componentes | Vitest + Testing Library | Estados de tela (vazio, erro, carregando, dados) | Estados principais cobertos |
| Ponta a ponta | Playwright + adaptador `fs-memory` | Jornadas das histórias M | Uma jornada por épico |
| Acessibilidade | axe-core no Playwright | Todas as rotas | 0 violações sérias |
| Manual | Roteiro em [`implementation-plan.md`](../refinements/implementation-plan.md) §6 | Claude Code real em Windows e Linux | Antes de cada publicação |

- Fixtures em `fixtures/`, todas sintéticas: projetos de exemplo criados para o teste, sem dados de projetos reais.
- Relógio injetado (`Clock`) para testar "sem sinal" e inatividade.

## Consequências
- (+) A maior parte da lógica é verificada sem navegador nem Claude Code.
- (−) A File System Access API real só é exercitada no teste manual; mitigado mantendo o adaptador `fs-access` fino.
