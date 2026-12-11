# ADR-012: Estratégia de testes

**Status:** Aceito · 2026-12-10 · Emenda em 2026-12-11 (decisão do usuário): momento e autoria dos testes

## Decisão
Os testes são escritos depois que o usuário aprova a implementação e cobrem tudo o que foi entregue. Quem os escreve é o `qa-engineer-agent`, em todos os níveis; o roteiro manual é executado com o usuário.

| Nível | Ferramenta | Escopo | Meta |
|---|---|---|---|
| Unidade (domínio) | Vitest | Projeção de sessões, árvore, sequência, métricas | ≥ 90% linhas; 100% ramos na projeção |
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
- (+) Os testes são escritos uma vez, sobre uma implementação já aprovada.
- (−) Defeitos que um teste revelaria só aparecem depois da aprovação da implementação, e a correção pode exigir nova aprovação.

## Emenda de 2026-12-11
Muda apenas quando os testes são escritos e por quem; ferramentas, níveis e metas (RNF24) continuam os mesmos. Substitui a prática anterior de escrever os testes de domínio antes da implementação.

| Alternativa | Por que não |
|---|---|
| Manter os testes de domínio antes do código | Contraria a decisão do usuário |
| ADR novo substituindo este | A estratégia de testes continua a mesma; não muda camada, contrato, dependência, segurança nem implantação, e é fácil de reverter |
