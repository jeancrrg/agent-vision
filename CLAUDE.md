# agent-vision

App web local que mostra um time de agentes do Claude Code trabalhando: robôs num escritório virtual em pixel art, árvore e sequência de chamadas, tokens e histórico. Sem backend; um coletor Node.js sem dependências grava eventos na pasta do projeto monitorado. Nenhum dado sai do computador.

## Regra principal: só a pasta `.claude`
- Em qualquer projeto monitorado, o app web tem acesso **somente à pasta `.claude`**, escolhida pelo usuário. Outra pasta é recusada; a raiz nunca é pedida.
- Lê `agents/`, `settings.json` e `agent-vision/`; escreve só em `settings.json` e `agent-vision/`, com confirmação.
- Todos os arquivos de controle ficam em `.claude/agent-vision/`.
- Nenhum componente nem agente lê, lista ou escreve fora da `.claude` de um projeto monitorado. O desenvolvimento do próprio agent-vision segue os escopos do `TEAM.md`.
- Única exceção, autorizada pelo usuário: o coletor lê o transcript indicado pelo hook, em `~/.claude/projects/`, só para somar tokens (ADR-017). Não criar outra.

## O problema
Quem delega trabalho a um time de agentes só tem o terminal. O app responde: quais agentes o orquestrador chamou, em que ordem e para quê; quem está rodando e quem chamou quem; quanto cada um consumiu; quais nunca são chamados. O app mostra; quem julga é o usuário.

**Usuário principal:** dev orquestrador. **Secundário:** espectador de demonstração.

**Fora do MVP:** avaliação automática de aderência, login, acesso remoto, outras ferramentas além do Claude Code, importação de sessões antigas, custo em moeda, IA no app, mobile, Firefox, Safari, macOS.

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
- Escrita no projeto do usuário só em `.claude/settings.json` e `.claude/agent-vision/`, com confirmação (RNF04).
- Coletor sem dependências, sempre sai com 0 (RNF11, ADR-013).
- Domínio puro (RNF25).
- Estado nunca só por cor; WCAG 2.2 AA.
- Código sem comentário e com tab largura 4.
- Sem deploy antes do MVP aprovado, e feito pelo usuário (plano §9).
- Sem push sem aprovação daquele push.
- Branches só no formato `feature/phase-<fase>-<descricao>` (plano §8.9).

## Stack
| Área | Escolha |
|---|---|
| Linguagem | TypeScript 6 `strict`, Node 22.13 no repositório, coletor compatível com Node 18+ |
| App | React 19, React Router em hash, Zustand, CSS Modules e tokens próprios |
| Build | Vite 8; esbuild no coletor (Fase 3) |
| Testes | Vitest 5, Testing Library, Playwright, axe-core |
| Monorepo | pnpm 11 workspaces |
| Planejado | Zod, `yaml`, `marked`, DOMPurify (ADR-007), ainda não instalados |

## Estrutura
```text
agent-vision/
├── CLAUDE.md · TEAM.md
├── .claude/            agents/, rules/, skills/, settings.json
├── apps/web/
│   ├── src/            domain, application, ports, adapters, worker, ui, main.tsx
│   ├── e2e/            Playwright e axe
│   ├── csp.ts          <meta> derivado do vercel.json
│   └── vercel.json     cabeçalhos e cache
├── packages/contract/  contrato de eventos
├── packages/collector/ coletor
├── fixtures/           hooks anonimizados e eventos sintéticos
├── sandbox/            time sintético do spike e testes manuais; não é produto
└── docs/               refinements/, adr/, user-stories/, design/
```
Pastas da arquitetura que ainda não existem são criadas pela história que as usar.

## Comandos
| Comando | Faz |
|---|---|
| `pnpm install --frozen-lockfile` | instala |
| `pnpm --filter @agent-vision/web dev` | desenvolvimento (a CSP só vale no build) |
| `pnpm lint` · `pnpm typecheck` · `pnpm format:check` | verificação estática |
| `pnpm test` | Vitest com cobertura |
| `pnpm build` · `pnpm e2e` | build e ponta a ponta |
| `pnpm audit --audit-level high` | auditoria |

Se `pnpm` não estiver no PATH, rodar o binário de cada ferramenta em `node_modules` e declarar que a auditoria ficou `NÃO VALIDADO`.

## Estado
Fases 0 (parcial: falta Linux), 1 e 2 feitas; a Fase 2 espera CI verde no GitHub. Próxima: Fase 3 (contrato, coletor, instalação; US-09 a US-13). `packages/contract` e `packages/collector` ainda são esqueletos. Conferir o plano §3 antes de confiar neste resumo.

## Como trabalhar aqui
A sessão principal roda como `tech-lead-agent`, que delega aos agentes de `.claude/agents/`. Papéis, frentes de trabalho, fluxo e definição de pronto em [TEAM.md](TEAM.md). Fluxo por história: skill `implement-story`.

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
| Design, tokens, robôs | `docs/design/` |
| Padrões de código | `.claude/rules/code-style.md` |
