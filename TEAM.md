# Time de agentes do agent-vision

## Propósito

Desenvolver o MVP do agent-vision história a história, com a especificação como fonte do código, qualidade provada por comando e decisão final sempre do usuário.

## Regra principal: só a pasta `.claude`

- Em qualquer projeto monitorado, o app web tem acesso **somente à pasta `.claude`**, escolhida pelo usuário. Outra pasta é recusada; a raiz nunca é pedida.
- Lê `agents/`, `settings.json` e `agent-vision/`; escreve só em `settings.json` e `agent-vision/`, com confirmação.
- Todos os arquivos de controle ficam em `.claude/agent-vision/`.
- Nenhum componente nem agente lê, lista ou escreve fora da `.claude` de um projeto monitorado. O desenvolvimento do próprio agent-vision segue os escopos do `TEAM.md`.
- Única exceção, autorizada pelo usuário: o coletor lê o transcript indicado pelo hook, em `~/.claude/projects/`, só para somar tokens (ADR-017). Não criar outra.

## Como o time trabalha

Orquestrador e trabalhadores. O `tech-lead-agent` recebe o objetivo, divide o trabalho, delega, confere e responde pelo resultado. É a sessão principal (`.claude/settings.json`). Só ele aciona agentes; especialistas entregam a ele e param.

```text
                        USUÁRIO
                           │
                           ▼
                    tech-lead-agent  (domínio e contrato)
                           │
   ┌──────────┬────────────┼─────────────┬────────────┐
   ▼          ▼            ▼             ▼            ▼
architect  integration    web            qa         devops
                           │
                           ▼
          code-reviewer  +  security-reviewer  (só leem)
```

## Integrantes

| Agente                       | Papel                                              | Escreve em                                                                                       |
| ---------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `tech-lead-agent`            | Orquestra, escreve domínio e contrato, faz commits | `apps/web/src/domain/`, `packages/contract/`, plano, documentos do time                          |
| `architect-agent`            | Decisões de desenho e ADRs                         | `docs/adr/`, `docs/refinements/architecture.md`                                                  |
| `integration-engineer-agent` | Coletor, instalação, adaptador `claude-code`       | `packages/collector/`, `apps/web/src/application/install/`, `apps/web/src/adapters/claude-code/` |
| `web-engineer-agent`         | App web, worker, telas, escritório                 | restante de `apps/web/src/`, `docs/prototypes/`                                                  |
| `qa-engineer-agent`          | Testes de aceite, fixtures, acessibilidade         | `apps/web/e2e/`, `fixtures/`                                                                     |
| `devops-engineer-agent`      | Monorepo, CI, `vercel.json`                        | configs da raiz, `.github/`, `apps/web/vercel.json`                                              |
| `code-reviewer-agent`        | Revisão de código, em toda entrega                 | nada                                                                                             |
| `security-reviewer-agent`    | Revisão de privacidade e segurança                 | nada                                                                                             |

Modelos: `sonnet` por padrão, `haiku` em tarefa simples, nunca Opus.

## Duas frentes de trabalho

O tech lead classifica o pedido **antes** de agir. Se não estiver claro, pergunta.

| Frente              | Quando                                                                                                            | O que percorre                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| **História**        | US, fase, funcionalidade, regra, contrato, arquitetura, dependência, escrita em arquivos, CSP                     | fluxo completo com 3 aprovações        |
| **Correção rápida** | ajuste pontual sem regra nova nem decisão de desenho (texto, estilo, comportamento isolado, configuração do time) | dono da área, verificação, 1 aprovação |

Na dúvida entre as duas, é história.

## Fluxo da história

```text
PREPARAR    tech-lead lê US e IDs, quebra em tarefas
   │        └─ muda contrato/camada/decisão? → architect
NÚCLEO      tech-lead: teste → domínio e contrato
   │
IMPLEMENTAR integration ∥ web ∥ devops
   │
   ■ APROVAÇÃO 1: implementação
   │
TESTAR      qa: um teste por critério ──FALHA──► dono corrige ──┐
   │                  ▲                                        │
   │                  └────────────────────────────────────────┘
   ■ APROVAÇÃO 2: testes
   │
REVISAR     code-reviewer + security ──FAIL──► dono corrige e revisa de novo
   │
   ■ APROVAÇÃO 3: validação final
   │
FECHAR      commit, atualizar plano  →  push só com aprovação própria
```

| Etapa       | Quem                 | Entrada                     | Saída                              |
| ----------- | -------------------- | --------------------------- | ---------------------------------- |
| Preparar    | tech lead, architect | US, requisitos, ADRs        | tarefas, interfaces                |
| Núcleo      | tech lead            | RN, contrato                | testes e funções puras             |
| Implementar | engenheiros          | tarefa delegada             | código com testes do próprio nível |
| Testar      | qa                   | critérios Dado/Quando/Então | testes de aceite e resultado       |
| Revisar     | revisores            | diff                        | achados e veredito                 |
| Fechar      | tech lead            | aprovação 3                 | commit e plano                     |

Aprovação é resposta explícita do usuário; não se acumula nem se herda. Ajuste pedido é feito na própria etapa e reapresentado. Passo a passo na skill `implement-story`.

## Fluxo da correção rápida

1. Tech lead confirma a classificação e o dono.
2. O dono aplica só o ajuste. Sem história nova e sem ADR.
3. Verificação: lint, tipos, formato e testes existentes; `security-reviewer-agent` se tocar nos gatilhos dele; `code-reviewer-agent` se mudar comportamento.
4. Tech lead apresenta o diff e o resultado; commit só após aprovação do usuário.

Se aparecer regra, contrato ou desenho no meio, parar e passar para o fluxo da história.

## Branches

Todas em `feature/`, no formato `feature/phase-<fase>-<descricao>` (ex.: `feature/phase-3-collector-events`). Regra completa em `.claude/rules/git.md` e no plano §8.9.

## Roteamento de dúvidas

| Dúvida                               | Vai para                                           |
| ------------------------------------ | -------------------------------------------------- |
| Requisito, regra, escopo, prioridade | usuário, pelo tech lead                            |
| Camada, porta, contrato, dependência | `architect-agent`                                  |
| Hook ou formato do Claude Code       | `integration-engineer-agent`                       |
| Design ou estado de tela não coberto | `web-engineer-agent`; se muda o resultado, usuário |
| Falha de CI ou ferramenta            | `devops-engineer-agent`                            |

## Definição de pronto

Fonte única. Falha de ambiente não é sucesso: o item fica `NÃO VALIDADO` e a entrega não fecha sem o usuário saber.

| #   | Critério                                      | Como verificar                  |
| --- | --------------------------------------------- | ------------------------------- |
| P1  | Lint sem erro nem aviso                       | `pnpm lint`                     |
| P2  | Tipos sem erro                                | `pnpm typecheck`                |
| P3  | Formatação                                    | `pnpm format:check`             |
| P4  | Testes e cobertura (RNF24)                    | `pnpm test`                     |
| P5  | Build                                         | `pnpm build`                    |
| P6  | E2E e acessibilidade                          | `pnpm e2e`                      |
| P7  | Auditoria sem vulnerabilidade alta ou crítica | `pnpm audit --audit-level high` |
| P8  | Sem comentário e com tab 4 no código novo     | revisão do diff                 |

Além da tabela: critérios de aceite cobertos, acessível por teclado, textos no módulo pt-BR, revisões sem bloqueante, documentação atualizada e aprovações do usuário.

## Princípios

- Cada área tem um dono.
- Requisito e regra vêm antes do código; domínio vem com teste antes.
- Revisor não é quem implementou.
- Evidência é saída de comando, não relato.
- Privacidade não se negocia: nada sai do computador, nada de conteúdo gravado.
- Só o essencial para o MVP.
- Push e publicação são decisões do usuário.

## Documentos

`CLAUDE.md` (contexto) · `.claude/agents/` (papéis) · `.claude/rules/` (regras, carregadas por caminho) · `.claude/skills/` (roteiros) · `docs/` (produto).
