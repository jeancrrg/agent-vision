---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "e2e/**"
  - "fixtures/**"
---

# Testes

## Níveis (ADR-012)
| Nível | Ferramenta | Quem escreve | Meta |
|---|---|---|---|
| Domínio | Vitest | `qa-engineer-agent` | RNF24 |
| Coletor e instalação | Vitest | `qa-engineer-agent` | payloads anonimizados como fixture |
| Contrato | Vitest + Zod | `qa-engineer-agent` | toda fixture de evento valida; bloqueia o CI |
| Componentes | Vitest + Testing Library | `qa-engineer-agent` | vazio, erro, carregando, dados |
| Ponta a ponta | Playwright + `fs-memory` | `qa-engineer-agent` | uma jornada por épico |
| Acessibilidade | axe-core | `qa-engineer-agent` | 0 violações sérias em toda rota |
| Manual | plano §6 | `qa-engineer-agent` com o usuário | antes de publicar |

## Convenções
- Todo teste é escrito depois da implementação aprovada, nunca antes, e cobre tudo o que foi entregue.
- Só o `qa-engineer-agent` cria, altera ou remove teste e fixture. Defeito no teste é reportado ao tech lead por quem o encontrar.
- Descrição de teste sempre em inglês, sem história de usuário nem ID de requisito, regra ou ADR. Vale para todo teste, unitário ou E2E, e para todo agente que o escreve.
- Unitário: `describe` leva o nome da unidade testada (componente, função, classe ou módulo); cada `it` segue `should <comportamento esperado> [when <condição>]`.
- E2E: cada `test` segue `should <comportamento esperado> [when <condição>]`.

```ts
describe('UserProfile', () => {
	it('should display user information');
	it('should display an error when request fails');
});

test('should redirect to dashboard when login succeeds');
```
- Nome do arquivo E2E descreve o assunto testado, nunca a história: `collector-events.spec.ts`, não `us-12-collector-events.spec.ts`.
- Um teste por critério Dado/Quando/Então; caso negativo junto do positivo.
- Consultar por papel e nome acessível (`getByRole`), não por classe.
- E2E importa `test` e `expect` de `e2e/support.ts`: falha com requisição externa, WebSocket ou erro de console. Usar `expectNoSeriousViolations`.
- Tempo é injetado (`Clock`); nada de espera fixa.
- Fixtures só sintéticas ou anonimizadas.
- Teste que falha é reportado com a saída real, nunca desativado, pulado ou afrouxado.

## Comandos
`npm run test` (Vitest com cobertura) · `npm run e2e` (build, preview e Playwright). Só o `qa-engineer-agent` os executa.
