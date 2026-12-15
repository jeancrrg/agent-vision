---
paths:
  - "src/**"
  - "e2e/**"
  - "*.config.*"
  - ".github/**"
---

# Padrões de código

Fonte única das convenções. Vale para produção e teste. O `code-reviewer-agent` valida o diff contra este arquivo. Padrão não coberto: devolver ao tech lead, que consulta o `architect-agent`.

## Regras obrigatórias
- **Sem comentário**, em nenhuma linguagem (`//`, `/* */`, JSDoc, `{/* */}`, `<!-- -->`, `#`). Nomes claros substituem o comentário; o motivo de uma decisão vai no ADR, no relatório ou no commit. Exceções: shebang e diretivas lidas por ferramenta (ex.: `/// <reference>`).
- **Tab com largura 4** (`.editorconfig`, `.prettierrc.json`). YAML não aceita tab: 4 espaços. Markdown usa espaços.
- Aspas simples, linha de até 100 colunas, final de linha LF, arquivo termina com nova linha.
- **Sem código morto:** nenhuma função, tipo, parâmetro, token ou dependência sem uso real na entrega.
- **Sem escopo extra:** só o que a história pede.

## TypeScript
- `strict`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noImplicitOverride`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`.
- Importação só de tipo usa `import type` (ou `type` no item).
- Sem `any`, sem `as` para calar erro e sem `!` quando um estreitamento resolve. Dado externo entra como `unknown` e é validado.
- `interface` para formato de objeto e porta; `type` para união e composição.
- **Tipagem explícita:** todo arquivo `.ts`/`.tsx` (produção, teste, config e E2E) tipa variáveis, parâmetros de função e de callback, e retornos de função. `npm run lint` bloqueia o que falta (`@typescript-eslint/typedef` e `explicit-function-return-type`). Exceção: desestruturação de objeto e array, que herda o tipo de quem fornece.
- Exportação nomeada. Adaptadores são criados por função fábrica (`createMemoryProjectFolder`).
- Estados são uniões literais (`'running' | 'done' | 'no_signal'`), não booleanos combinados.

## Nomes
| Item | Padrão | Exemplo |
|---|---|---|
| Arquivo de lógica | kebab-case | `describe-project.ts` |
| Pasta e arquivo de componente | minúsculo com traço | `kit/state-badge/state-badge.tsx` (ver `component-structure.md`) |
| CSS Module | na pasta do componente, mesmo nome | `kit/state-badge/state-badge.module.css` |
| Teste | ao lado do código | `describe-project.test.ts` |
| E2E | assunto do teste, sem número de história | `app-shell.spec.ts`, `collector-events.spec.ts` |
| Identificadores | inglês | `projectSession` |
| Texto da interface | português | `texts.nav.team` |
| Descrição de teste | inglês, `should ... when ...` (`testing.md`) | `should display an error when request fails` |

## React e CSS
- Componentes de função, um componente público por arquivo de tela; sem regra de negócio no componente.
- Estado global em Zustand, um store por área; selecionar só o campo usado.
- CSS Modules com classes em camelCase; cor, espaço, raio, fonte, sombra e duração só por token de `ui/tokens/tokens.css`.
- Textos só em `ui/texts.ts`. Nunca `dangerouslySetInnerHTML` sem sanitização.

## Dependências
- Versão exata (sem `^` ou `~`), lockfile atualizado, `engineStrict`.
- Execução permitida (ADR-007): React, React Router, Zustand, Zod, `yaml`, `marked`, DOMPurify. O coletor não tem nenhuma (ADR-013).
- Qualquer outra exige parecer do `architect-agent`, revisão do `security-reviewer-agent` e aprovação do usuário.
