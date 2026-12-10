# ADR-018: Projeto único em npm, sem monorepo

**Status:** Aceito · 2026-12-10 (decisão do usuário)

## Contexto
O repositório usava pnpm workspaces, com `apps/web`, `packages/contract` e `packages/collector`. O MVP não tem backend nem serviço separado: é um site estático, e o coletor é um arquivo gerado no build e gravado no projeto do usuário. Com um único artefato entregável, as pastas e os pacotes separados só somam comandos e arquivos.

## Decisão
- Um único pacote `agent-vision` na raiz, com `package.json`, `package-lock.json` e `index.html`.
- Código em `src/`: app (`ui/`, `application/`, `domain/`, `ports/`, `adapters/`), contrato (`src/contract/`) e coletor (`src/collector/`). Testes E2E em `e2e/`.
- Gerenciador: npm, com lockfile `package-lock.json`. Sem pnpm, sem workspaces.
- Versão fixa de dependências pelo `package-lock.json` (RNF05). `overrides` no `package.json` fixa `@types/node`.
- As fronteiras entre camadas continuam verificadas pelo ESLint (`eslint-plugin-boundaries`), agora dentro de `src/`.
- Outro cliente no futuro (por exemplo, um app mobile) não entra neste repositório. Se for necessário, entra em repositório próprio, por nova decisão registrada em ADR.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Manter pnpm workspaces | Um pacote não justifica workspaces; o usuário não quer os arquivos do pnpm |
| Pastas separadas sem workspace | Mesma complexidade de comandos, sem ganho |
| Monorepo preparado para mobile | Fora do MVP, que é só web sem backend; prever o cliente antes de existir é escopo extra |

## Consequências
- (+) Um `package.json`, um lockfile e um conjunto de comandos.
- (+) Instalação e CI mais simples.
- (−) Coletor e app compartilham as dependências de desenvolvimento; o coletor continua sem dependência de execução pelo build de arquivo único (ADR-013).
- (−) A separação física das camadas some; quem garante a fronteira é o lint.
- (−) Trocar de gerenciador obrigou a refazer o lockfile e a auditoria.

## Revisão (2026-12-10)

O `.npmrc` (`save-exact`, `engine-strict`) foi removido da raiz. A versão fixa passa a depender só do `package-lock.json` e de `npm ci`. Exigência de versão fixa do Node fica no `.nvmrc` e em `engines` do `package.json`.
