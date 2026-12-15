# Time de agentes do agent-vision

## Propósito

Desenvolver o MVP do agent-vision história a história, com a especificação como fonte do código, qualidade provada por comando e decisão final sempre do usuário.

## Regra principal: só a pasta `.claude`

- Em qualquer projeto monitorado, o app web tem acesso **somente à pasta `.claude`**, escolhida pelo usuário. Outra pasta é recusada; a raiz nunca é pedida.
- Lê `agents/`, `settings.json` e `agent-vision/`; escreve só em `settings.json` e `agent-vision/`, com confirmação, e no arquivo `agents/<nome>.md` que o usuário edita na aba Time, só ao clicar em _Salvar_ e sem sobrescrever mudança feita no disco (US-26, ADR-021).
- Todos os arquivos de controle ficam em `.claude/agent-vision/`.
- Nenhum componente nem agente lê, lista ou escreve fora da `.claude` de um projeto monitorado. O desenvolvimento do próprio agent-vision segue os escopos do `TEAM.md`.
- Única exceção, autorizada pelo usuário: o coletor lê o transcript indicado pelo hook, em `~/.claude/projects/`, só para somar tokens (ADR-017). Não criar outra.

## Como o time trabalha

Orquestrador e trabalhadores. O `tech-lead-agent` recebe o objetivo, divide o trabalho, delega, confere e responde pelo resultado. É a sessão principal (`.claude/settings.json`). Só ele aciona agentes; especialistas entregam a ele e param.

```text
                        USUÁRIO
                           │
                           ▼
                    tech-lead-agent
                           │
   ┌──────────┬────────────┼─────────────┬────────────┐
   ▼          ▼            ▼             ▼            ▼
architect  integration    web            qa         devops
                           │
                           ▼
   code-reviewer  +  design-reviewer  +  security-reviewer  (só leem)
```

## Integrantes

| Agente                       | Responsabilidade exclusiva                             | Escreve em                                                                                 | Ferramentas                                            |
| ---------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `tech-lead-agent`            | orquestrar, delegar, commit, push aprovado             | plano, `CLAUDE.md`, `TEAM.md`, `.claude/`                                                  | Read, Grep, Glob, Write, Edit, Bash, Agent (só o time) |
| `architect-agent`            | decidir desenho, propor ADR                            | `docs/adr/`, `architecture.md`                                                             | Read, Grep, Glob, Write, Edit                          |
| `integration-engineer-agent` | coletor, instalação, contrato, adaptador `claude-code` | `src/collector/`, `src/contract/`, `src/application/install/`, `src/adapters/claude-code/` | Read, Grep, Glob, Write, Edit, Bash                    |
| `web-engineer-agent`         | app, telas, worker, domínio                            | restante de `src/`, `index.html`, `docs/prototypes/`                                       | Read, Grep, Glob, Write, Edit, Bash                    |
| `qa-engineer-agent`          | todo teste, axe, roteiro manual                        | `*.test.ts(x)`, `e2e/`, `fixtures/`, `sandbox/`, `vitest.setup.ts`, `manual-test-*.md`     | Read, Grep, Glob, Write, Edit, Bash                    |
| `devops-engineer-agent`      | CI, lint, build, dependências                          | `.github/`, `scripts/`, configs da raiz, `vercel.json`                                     | Read, Grep, Glob, Write, Edit, Bash                    |
| `code-reviewer-agent`        | revisar, verificação estática                          | nada                                                                                       | Read, Grep, Glob, Bash (leitura)                       |
| `security-reviewer-agent`    | revisar privacidade                                    | nada                                                                                       | Read, Grep, Glob, Bash (leitura)                       |
| `design-reviewer-agent`      | revisar fidelidade ao design system, `design:check`    | nada                                                                                       | Read, Grep, Glob, Bash (leitura)                       |

Modelos: `sonnet` por padrão, `haiku` em tarefa simples, nunca Opus.

## Permissões

Cada responsabilidade e cada caminho têm um único dono. Ninguém escreve no que é de outro, nem o tech lead e nem a pedido. A trava `.claude/hooks/guard.mjs`, ligada em `.claude/settings.json`, aplica isso antes de cada Write, Edit e Bash:

- escrita no caminho de outro dono é recusada;
- caminho sem dono (requisitos, histórias, design, `LICENSE`) e a própria trava pedem aprovação do usuário;
- git que altera o repositório é só do tech lead; `push` sempre pede aprovação;
- push na `master` e merge de PR são recusados a todos os agentes;
- instalar dependência é só do devops;
- `npm run format` é recusado; cada um formata só os próprios arquivos.

Limite: no Bash a trava confere redirecionamento, `rm`, `mv`, `cp`, `tee`, `sed -i` e formatadores. Um script que grava arquivo por dentro passa; o tech lead confere o diff. No push, só a forma `git push [-u] origin feature/phase-...` é aceita, e a conferência é do texto do comando: um script em arquivo, um alias já configurado ou um verbo montado em tempo de execução passa. Comando que apenas cite esses verbos depois de `git` ou `gh` também é recusado; mensagem de commit assim vai por `git commit -F`. A barreira definitiva é a proteção da `master` no GitHub.

**Só o `qa-engineer-agent` executa testes** (`npm run test` e `npm run e2e`). Os engenheiros conferem o próprio trabalho com `lint`, `typecheck`, `format:check` e `build`. A evidência de testes é a saída do QA; a da verificação estática é a do `code-reviewer-agent`, que não executa testes.

## Design system

O design está fechado e aprovado; o código transcreve. Fonte: `docs/design/` (pranchas em `reference/`, regras em `componentes.md`, `telas/`, `cena.md`, `robos.md`), tokens em `src/ui/tokens/` e arte em `src/ui/assets/pixel/`, todos exportados do design system e não editados à mão. Todo o time segue `.claude/rules/design-system.md` e carrega a skill `design-system` antes de trabalho de interface. Tela sem prancha não existe no MVP. Requisito, RN, ADR, privacidade e acessibilidade prevalecem sobre a prancha. Desvio de tela é declarado com o motivo, e o `design-reviewer-agent` revisa toda entrega que toque `src/ui/`, `index.html` ou a cena.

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
IMPLEMENTAR integration ∥ web ∥ devops
   │
   ■ APROVAÇÃO 1: implementação
   │
TESTAR      qa: todos os testes necessários ──FALHA──► dono corrige ──┐
   │                  ▲                                              │
   │                  └──────────────────────────────────────────────┘
   ■ APROVAÇÃO 2: testes
   │
REVISAR     code-reviewer + design + security ──FAIL──► dono corrige e revisa de novo
   │
   ■ APROVAÇÃO 3: validação final, autoriza commit e push
   │
FECHAR      atualizar plano, commit e push da branch da fase
```

| Etapa       | Quem                 | Entrada                                          | Saída                          |
| ----------- | -------------------- | ------------------------------------------------ | ------------------------------ |
| Preparar    | tech lead, architect | US, requisitos, ADRs                             | tarefas, interfaces            |
| Implementar | engenheiros          | tarefa delegada                                  | código funcionando             |
| Testar      | qa                   | código aprovado, RN, critérios Dado/Quando/Então | todos os testes e resultado    |
| Revisar     | revisores            | diff                                             | verificação, achados, veredito |
| Fechar      | tech lead            | aprovação 3                                      | plano, commit e push           |

Aprovação é resposta explícita do usuário; não se acumula nem se herda. Ajuste pedido é feito na própria etapa e reapresentado. Passo a passo na skill `implement-story`.

## Fluxo da correção rápida

1. Tech lead confirma a classificação e o dono.
2. O dono aplica só o ajuste. Teste afetado é ajustado pelo `qa-engineer-agent`. Sem história nova e sem ADR.
3. Testes pelo `qa-engineer-agent`; verificação estática pelo `code-reviewer-agent`; `security-reviewer-agent` se tocar nos gatilhos dele.
4. Tech lead apresenta o diff e o resultado; commit só após aprovação do usuário.

Se aparecer regra, contrato ou desenho no meio, parar e passar para o fluxo da história.

## Branches

Todas em `feature/`, no formato `feature/phase-<fase>-<descricao>` (ex.: `feature/phase-3-collector-events`), **uma única por fase**: todas as histórias e correções da fase entram nela, em commits separados. Regra completa em `.claude/rules/git.md` e no plano §8.9.

## Roteamento de dúvidas

| Dúvida                               | Vai para                                 |
| ------------------------------------ | ---------------------------------------- |
| Requisito, regra, escopo, prioridade | usuário, pelo tech lead                  |
| Camada, porta, contrato, dependência | `architect-agent`                        |
| Hook ou formato do Claude Code       | `integration-engineer-agent`             |
| Design ou estado de tela não coberto | usuário, pelo tech lead; nada se inventa |
| Falha de CI ou ferramenta            | `devops-engineer-agent`                  |

## Definição de pronto

Fonte única. Falha de ambiente não é sucesso: o item fica `NÃO VALIDADO` e a entrega não fecha sem o usuário saber.

| #   | Critério                                      | Como verificar                   | Quem                    |
| --- | --------------------------------------------- | -------------------------------- | ----------------------- |
| P1  | Lint sem erro nem aviso                       | `npm run lint`                   | `code-reviewer-agent`   |
| P2  | Tipos sem erro                                | `npm run typecheck`              | `code-reviewer-agent`   |
| P3  | Formatação                                    | `npm run format:check`           | `code-reviewer-agent`   |
| P4  | Testes e cobertura (RNF24)                    | `npm run test`                   | `qa-engineer-agent`     |
| P5  | Build                                         | `npm run build`                  | `code-reviewer-agent`   |
| P6  | E2E e acessibilidade                          | `npm run e2e`                    | `qa-engineer-agent`     |
| P7  | Auditoria sem vulnerabilidade alta ou crítica | `npm run audit`                  | `code-reviewer-agent`   |
| P8  | Sem comentário e com tab 4 no código novo     | revisão do diff                  | `code-reviewer-agent`   |
| P9  | Fiel ao design system, sem erro no script     | `npm run design:check` e prancha | `design-reviewer-agent` |

Além da tabela: critérios de aceite cobertos, acessível por teclado, textos no módulo pt-BR, revisões sem bloqueante, documentação atualizada e aprovações do usuário.

## Princípios

- Cada responsabilidade e cada caminho têm um só dono.
- Requisito e regra vêm antes do código; os testes vêm depois da implementação aprovada e cobrem tudo o que foi entregue.
- Revisor não é quem implementou.
- Evidência é saída de comando, não relato.
- Privacidade não se negocia: nada sai do computador, nada de conteúdo gravado.
- Só o essencial para o MVP.
- Push e publicação são decisões do usuário.

## Documentos

`CLAUDE.md` (contexto) · `.claude/agents/` (papéis) · `.claude/rules/` (regras, carregadas por caminho) · `.claude/skills/` (roteiros) · `docs/` (produto).
