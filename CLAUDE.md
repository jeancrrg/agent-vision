# agent-vision

App web local que mostra um time de agentes do Claude Code trabalhando: robôs num escritório virtual em pixel art, árvore e sequência de chamadas, tokens e resumo do time. Sem backend; um coletor Node.js sem dependências grava eventos na pasta do projeto monitorado. Nenhum dado sai do computador.

## Regra principal: só a pasta `.claude`
- Em qualquer projeto monitorado, o app web tem acesso **somente à pasta `.claude`**, escolhida pelo usuário. Outra pasta é recusada; a raiz nunca é pedida.
- Lê `agents/`, `settings.json` e `agent-vision/`; escreve só em `settings.json` e `agent-vision/`, com confirmação, e no arquivo `agents/<nome>.md` que o usuário edita na aba Time, só ao clicar em *Salvar* e sem sobrescrever mudança feita no disco (US-26, ADR-021).
- Todos os arquivos de controle ficam em `.claude/agent-vision/`.
- Nenhum componente nem agente lê, lista ou escreve fora da `.claude` de um projeto monitorado. O desenvolvimento do próprio agent-vision segue os escopos do `TEAM.md`.
- Única exceção, autorizada pelo usuário: o coletor lê o transcript indicado pelo hook, em `~/.claude/projects/`, só para somar tokens (ADR-017). Não criar outra.

## O problema
Quem delega trabalho a um time de agentes só tem o terminal. O app responde: quais agentes o orquestrador chamou, em que ordem e para quê; quem está rodando e quem chamou quem; quanto cada um consumiu; quais nunca são chamados. O app mostra; quem julga é o usuário.

**Usuário principal:** dev orquestrador. **Secundário:** espectador de demonstração.

**Fora do MVP:** toda tela ou função sem prancha no design system (histórico de sessões e detalhe com replay, limpeza de histórico, diagnóstico, página "Como funciona"), avaliação automática de aderência, login, acesso remoto, outras ferramentas além do Claude Code, importação de sessões antigas, custo em moeda, IA no app, mobile, Firefox, Safari, macOS.

## Como funciona
```text
Claude Code ──hooks──► collector.mjs ──append──► .claude/agent-vision/events/<sessão>.jsonl
                                                          │
Chrome/Edge: app web ◄── File System Access API ──────────┘
   worker: leitura incremental, parsing, projeção ──► store Zustand ──► telas e cena
```

O app também instala o coletor: mostra a prévia, faz backup e acrescenta hooks ao `.claude/settings.json` do projeto monitorado.

## Glossário
| Termo | Significado |
|---|---|
| Projeto | repositório representado pela sua pasta `.claude` |
| Orquestrador | quem conduz a sessão principal e delega |
| Sessão | uma sessão do Claude Code; unidade do histórico |
| Pedido | mensagem do usuário dentro da sessão |
| Chamada | uma invocação de agente, com chamador, duração e tokens |
| Sem sinal | chamada sem término dentro do prazo (15 min) |
| Coletor | script de hook que grava os eventos |

## Regras que não se quebram
- Nenhuma requisição de rede nem recurso externo (RNF02, RNF03).
- Nunca gravar prompt, resposta, código ou entrada de ferramenta (RNF01, RN-07).
- Escrita no projeto do usuário só em `.claude/settings.json`, `.claude/agent-vision/` e no `.claude/agents/<nome>.md` editado pelo usuário, com confirmação (RNF04, ADR-021).
- Coletor sem dependências, sempre sai com 0 (RNF11, ADR-013).
- Domínio puro (RNF25).
- Estado nunca só por cor; WCAG 2.2 AA.
- Interface só como o design system: tela sem prancha não existe (seção Interface).
- Código sem comentário e com tab largura 4.
- Sem deploy antes do MVP aprovado, e feito pelo usuário (plano §9).
- Sem push sem aprovação do usuário: na história, a 3ª aprovação autoriza commit e push; fora dela, aprovação daquele push.
- Branches só no formato `feature/phase-<fase>-<descricao>`, uma única por fase (plano §8.9).

## Interface
O app tem design system fechado e aprovado, em `docs/design/`. **Antes de criar, alterar, testar ou revisar qualquer interface, componente, CSS, tela ou arte, carregar a skill `design-system`.** Ela diz onde está cada medida; a regra é `.claude/rules/design-system.md`.

Em uma linha: React 19 + CSS Modules + variáveis CSS (sem Tailwind, sem lib de componentes nem de gráficos); cor, espaço, raio, fonte, z-index e duração só de `var(--token)` em `src/ui/tokens/tokens.css`; tema claro padrão e escuro completo; estado de agente sempre com ícone + texto; foco visível obrigatório; zero recurso externo em runtime; textos pt-BR em `src/ui/texts.ts`; mínimo de 1280 px.

`npm run design:check` precisa passar antes de qualquer entrega de UI, e o `design-reviewer-agent` revisa. Quando o design não cobrir um caso, perguntar: não inventar tela nova. Requisito, RN, ADR, privacidade e acessibilidade prevalecem sobre a prancha (ex.: pasta `.claude`, não a raiz; eventos em `.claude/agent-vision/`).

## Stack
| Área | Escolha |
|---|---|
| Linguagem | TypeScript 6 `strict`, Node 22.13 no repositório, coletor compatível com Node 18+ |
| App | React 19, React Router em hash, Zustand, CSS Modules e tokens próprios |
| Build | Vite 8; esbuild no coletor |
| Testes | Vitest 5, Testing Library, Playwright, axe-core |
| Projeto | pacote único, sem monorepo (ADR-018); npm com `package-lock.json` |
| Contrato | Zod 4, com JSON Schema gerado |
| Planejado | `yaml`, `marked`, DOMPurify (ADR-007), ainda não instalados |

## Estrutura
```text
agent-vision/
├── CLAUDE.md · TEAM.md · LICENSE
├── package.json · package-lock.json · .nvmrc
├── index.html                  página única do app
├── src/                        SPA React e código compartilhado
│   ├── ui/ · application/ · ports/ · adapters/ · main.tsx
│   ├── domain/                 regras puras
│   ├── contract/               contrato de eventos v1
│   └── collector/              coletor Node.js, sem dependências
├── e2e/                        Playwright e axe
├── fixtures/                   hooks anonimizados, eventos e transcripts sintéticos
├── scripts/                    build do coletor e design-check
├── generated/                  saída do build do coletor, fora do git
├── csp.ts · vercel.json        CSP do build e cabeçalhos
├── vite.config.ts · vitest.config.ts · playwright.config.ts · eslint.config.js
├── tsconfig.json · tsconfig.node.json
├── .claude/ · docs/            time de agentes e documentação
├── sandbox/                    time sintético do spike e testes manuais; não é produto
└── .github/workflows/ci.yml
```
Pastas da arquitetura que ainda não existem são criadas pela história que as usar.

## Estrutura da aplicação
Resumo do que existe em `src/` e `e2e/`. Componentes ficam em pasta própria, com nomes em minúsculo e traço (`.claude/rules/component-structure.md`).

| Pasta / arquivo | Conteúdo |
|---|---|
| `src/main.tsx` | ponto de entrada do React |
| `src/domain/` | regras puras: `folder-path.ts` (validação de caminho relativo), `utf8-text.ts` (decodificação UTF-8 estrita), `session.ts` e `project-session.ts` (projeção da sessão), `event-lines.ts` (linhas de evento), `call-sequence.ts`, `call-tree.ts`, `team-roster.ts`, `call-changes.ts` e `agent-look.ts` (cor e traços do robô) |
| `src/ports/` | interfaces: `clock.ts`, `event-source.ts`, `folder-picker.ts`, `live-feed.ts`, `project-folder.ts`, `storage.ts` |
| `src/adapters/fs-memory/` | implementação de `project-folder` em memória e projeto de demonstração (`demo-project.ts`) com sessões ao vivo fictícias (`demo-live-feed.ts`) |
| `src/adapters/fs-access/` | seletor de pasta e `project-folder` sobre a File System Access API |
| `src/adapters/indexeddb/` | implementação de `storage` no IndexedDB |
| `src/application/` | casos de uso: `project-catalog.ts` (adicionar e abrir projetos), `describe-project.ts` (conta agentes), `live-feed.ts`, `install/` (monitoramento) |
| `src/contract/` | contrato dos eventos v1: `event.ts` (tipos e schema Zod), `version.ts` (sem dependências, usado pelo coletor), `event.schema.json` |
| `src/collector/` | coletor Node.js sem dependências: `main.ts` (entrada), `run.ts`, `normalize.ts` (campos permitidos), `tokens.ts`, `paths.ts` (contenção de escrita), `log.ts`, `ulid.ts` |
| `src/ui/shell/` | casca do app: `app.tsx` (rotas e navegador sem suporte), `layout.tsx` (cabeçalho, navegação, tema), `brand.tsx`, `routes.tsx` |
| `src/ui/viz/` | árvore, sequência, lista do time e detalhe da chamada |
| `src/ui/screens/` | telas: `live`, `project-gate`, `projects`, `project-card`, `monitoring`, `not-found`, `unsupported-browser`, `screen` (moldura comum) |
| `src/ui/kit/` | componentes base: `button`, `card`, `dialog`, `diff-view`, `state-badge`, `table`, `tabs`, `icons` |
| `src/ui/state/` | `ui-store.ts` (Zustand: tema e estado de tela), `projects-context.ts` e `use-project.ts` |
| `src/ui/tokens/` | exportados do design system, não editar à mão: `tokens.css` (fonte da verdade dos tokens), `tokens.ts` (canvas e SVG), `agents.ts` (cor e robô do agente) |
| `src/ui/assets/pixel/` | arte aprovada exportada (cena dia e noite, robôs, poses, cabeças), não editar à mão |
| `src/ui/theme/` | base sobre `src/ui/tokens/`: `typography.css`, `base.css` (tamanhos sem token, foco e reset), `agents.css`, `fonts.css` e `fonts/` (woff2 empacotadas, licença OFL), `index.ts`, `colors.test.ts` (contraste WCAG) |
| `src/ui/assets/` | `logo.svg`, `closed-office.svg` e `office-building.svg`, empacotados |
| `src/ui/texts.ts` | textos da interface |
| `src/ui/support.ts` | detecção de navegador com suporte e de modo demonstração |
| `src/ui/csp.test.ts` | teste da CSP do build |
| `e2e/` | Playwright: `demo`, `headers`, `app-shell`, `unsupported-browser`, `projects`, `monitoring-*`, `collector-events`, `collector-failures`, `collector-timing` (roda sozinho, depois dos demais), `agent-tokens`; `support.ts` e arquivos `*-harness.ts` com utilitários |
| `fixtures/hooks/win32/` | cinco transcrições sintéticas de hooks (`s1` a `s5`), sem dados reais |
| `fixtures/transcripts/` | transcripts sintéticos para o cálculo de tokens |
| `scripts/build-collector.mjs` | empacota o coletor em `generated/collector.mjs` com esbuild |
| `scripts/design-check.mjs` | verificação do design system (cor fora do token, recurso externo, foco removido, escalas, texto fora de `texts.ts`) |

Testes `*.test.ts(x)` ficam ao lado do código que testam. Estilo de componente é `*.module.css` na mesma pasta.

## Comandos
| Comando | Faz |
|---|---|
| `npm ci` | instala, a partir do lockfile |
| `npm run dev` | desenvolvimento (a CSP só vale no build) |
| `npm run lint` · `npm run typecheck` · `npm run format:check` | verificação estática |
| `npm run test` | Vitest com cobertura |
| `npm run build:collector` | gera `generated/collector.mjs` |
| `npm run build` · `npm run e2e` | build e ponta a ponta; ambos geram o coletor antes |
| `npm run design:check` | verificação do design system; `node scripts/design-check.mjs --changed` só no que mudou |
| `npm run audit` | auditoria |

Se `npm` não estiver no PATH, rodar o binário de cada ferramenta em `node_modules` e declarar que a verificação ficou `NÃO VALIDADO`.

## Estado
Fases 0 (parcial: falta Linux), 1 e 2 feitas. Fase 3: US-09 a US-13 entregues. Fase 4: US-01 entregue. Fase 5: fonte real F1 a F5 entregues, RNF10 pendente. Em 2026-12-15 entrou o design system definitivo (`docs/design/`) e o alinhamento DS1 (tokens) foi entregue, com `design:check` sem erros e no CI; faltam DS2 (kit), DS3 (casca) e DS4 (identidade do agente) antes das telas restantes. Conferir o plano §3 antes de confiar neste resumo.

## Como trabalhar aqui
A sessão principal roda como `tech-lead-agent`, que delega aos agentes de `.claude/agents/`. Cada agente tem responsabilidade exclusiva, aplicada pela trava `.claude/hooks/guard.mjs`: o tech lead não escreve código, e só o `qa-engineer-agent` escreve e executa testes. Todo o time segue o design system (`.claude/rules/design-system.md`, skill `design-system`) e o `design-reviewer-agent` revisa toda entrega de interface. Papéis, frentes de trabalho, fluxo e definição de pronto em [TEAM.md](TEAM.md). Fluxo por história: skill `implement-story`.

Modelos: `sonnet` por padrão e `haiku` em tarefas simples. Nunca Opus.

## Onde está cada coisa
| Assunto | Arquivo |
|---|---|
| Requisitos e regras de negócio | `docs/refinements/requirements.md` |
| Arquitetura e contrato de eventos | `docs/refinements/architecture.md` |
| Plano, fases, riscos, publicação | `docs/refinements/implementation-plan.md` |
| Achados sobre os hooks | `docs/refinements/phase-0-spike-report.md` |
| Decisões | `docs/adr/` |
| Histórias e critérios | `docs/user-stories/` |
| Design system: visão e índice | `docs/design/README.md` |
| Componentes, telas, cena, robôs | `docs/design/componentes.md`, `telas/`, `cena.md`, `robos.md` |
| Pranchas (desenho exato) | `docs/design/reference/*.dc.html` |
| Tokens e cor do agente | `src/ui/tokens/` |
| Padrões de código | `.claude/rules/code-style.md` |
