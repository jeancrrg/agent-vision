---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "apps/web/e2e/**"
  - "fixtures/**"
---

# Testes

## Níveis (ADR-012)
| Nível | Ferramenta | Quem escreve | Meta |
|---|---|---|---|
| Domínio | Vitest | `tech-lead-agent`, antes do código | RNF24 |
| Coletor | Vitest | `integration-engineer-agent` | payloads anonimizados como fixture |
| Contrato | Vitest + Zod | `tech-lead-agent` | toda fixture de evento valida; bloqueia o CI |
| Componentes | Vitest + Testing Library | `web-engineer-agent` | vazio, erro, carregando, dados |
| Ponta a ponta | Playwright + `fs-memory` | `qa-engineer-agent` | uma jornada por épico |
| Acessibilidade | axe-core | `qa-engineer-agent` | 0 violações sérias em toda rota |
| Manual | plano §6 | `qa-engineer-agent` com o usuário | antes de publicar |

## Convenções
- Nome em português citando a história: `US-14: mostra o agente como ativo`.
- Um teste por critério Dado/Quando/Então; caso negativo junto do positivo.
- Consultar por papel e nome acessível (`getByRole`), não por classe.
- E2E importa `test` e `expect` de `e2e/support.ts`: falha com requisição externa, WebSocket ou erro de console. Usar `expectNoSeriousViolations`.
- Tempo é injetado (`Clock`); nada de espera fixa.
- Fixtures só sintéticas ou anonimizadas.
- Teste que falha é reportado com a saída real, nunca desativado, pulado ou afrouxado.

## Comandos
`pnpm test` (Vitest com cobertura) · `pnpm e2e` (build, preview e Playwright).
