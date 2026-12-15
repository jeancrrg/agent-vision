---
paths:
  - "src/ui/**"
---

# Estrutura de componentes

Um componente React = uma pasta, dentro do grupo (`kit/`, `screens/`, `shell/`). Nomes de pasta e arquivo são sempre minúsculos, separados por traço (kebab-case):

```text
kit/state-badge/
├── state-badge.tsx          componente (exportação nomeada)
├── state-badge.module.css   estilo próprio do componente
└── state-badge.test.tsx     testes do componente
```

## Regras
- **Arquivos da pasta:** `Nome.tsx` obrigatório; `Nome.module.css` quando o componente tem estilo; `Nome.test.tsx` quando tem teste. Nada mais na pasta (sem `index.ts` de reexportação, sem arquivos de apoio).
- **Nome:** pasta e arquivos em minúsculas com traço (`state-badge`, `state-badge.tsx`, `state-badge.module.css`, `state-badge.test.tsx`). O nome exportado segue a convenção do TypeScript: `StateBadge`. Os imports apontam para o arquivo: `import { StateBadge } from '../state-badge/state-badge'`.
- **Exceção:** `OFL.txt` (licença de fonte) mantém o nome original.
- **Donos:** componente e estilo, `web-engineer-agent`; teste, `qa-engineer-agent`.
- **Um componente por pasta.** Conjunto de ícones é um componente de conjunto: `kit/icons/icons.tsx`.
- **CSS não é compartilhado entre componentes.** Quando dois componentes precisam da mesma regra, cada um tem a sua no próprio `.module.css`. Valor de design vai para `ui/tokens/tokens.css`, nunca para um CSS comum.
- **Teste:** o teste de um componente fica na pasta dele. Teste de composição (ex.: `App`) fica na pasta do componente raiz.
- **Não é componente:** rotas, store, textos, suporte, tipos e assets ficam direto na pasta do módulo, sem pasta própria (ex.: `shell/routes.tsx`, `state/ui-store.ts`, `texts.ts`).
- **Grupos:** `kit/` tem componentes base reutilizáveis; `screens/` tem uma tela por pasta; `shell/` tem a casca do app.
