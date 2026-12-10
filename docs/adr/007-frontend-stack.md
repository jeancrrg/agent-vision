# ADR-007: Stack do front-end

**Status:** Aceito · 2026-12-10

## Contexto
App estático, interativo, com tipagem forte e poucos componentes de terceiros.

## Decisão
| Área | Escolha | Motivo |
|---|---|---|
| Linguagem | TypeScript (`strict`) | Contrato compartilhado entre coletor e app |
| UI | React 19 | Ecossistema e conhecimento do mantenedor |
| Build | Vite | Build estático rápido; suporte nativo a workers |
| Estado | Zustand | Pequeno, sem boilerplate, fácil de alimentar a partir do worker |
| Rotas | React Router em modo hash | Funciona em qualquer hospedagem estática sem reescrita de URL |
| Validação | Zod | Schema dos eventos com mensagens de erro claras |
| Frontmatter | `yaml` (parser) | Ler o cabeçalho dos agentes |
| Markdown | `marked` + `DOMPurify` | Mostrar instruções dos agentes com segurança |
| Cena | Canvas 2D sem biblioteca | Ver ADR-016 |
| Estilo | CSS Modules + variáveis CSS | Sem dependência de framework visual (ADR-011) |
| Testes | Vitest, Testing Library, Playwright | ADR-012 |
| Projeto | npm, pacote único | `src/` (app, contrato e coletor) |

## Alternativas consideradas
- Svelte/Solid: menores, mas menos familiares ao mantenedor.
- Redux Toolkit: mais cerimônia que o necessário.
- Tailwind: rápido, mas acopla o visual a classes utilitárias; preferido um design system próprio com tokens.

## Consequências
- (+) Poucas dependências de execução (React, Zustand, Router, Zod, yaml, marked, DOMPurify).
- (−) Gráficos e linha do tempo exigem implementação própria (ADR-011).
## Revisão (2026-12-10)
Por [ADR-018](018-single-npm-project.md), o monorepo pnpm da linha "Monorepo" deixa de existir; o projeto é um pacote npm.
