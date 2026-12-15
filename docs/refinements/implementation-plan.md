# agent-vision: plano de implementação

> Versão 2.17 · 2026-12-11 · Status: **aprovado**
> Substitui a versão 1 (2026-12-09). O produto é construído do zero: nenhum código, tela ou time de agentes de outros projetos é usado como referência ou base.
> 2.1: fluxo esperado e aderência saíram do MVP. O usuário confere sozinho, pela árvore e pela sequência de chamadas, se o orquestrador chamou os agentes certos.
> 2.2: hospedagem na Vercel (ADR-015) e time de agentes de desenvolvimento (§8).
> 2.3: MVP apenas para navegadores em Windows e Linux; macOS fica para depois.
> 2.4: escritório virtual no MVP (ADR-016, Fase 5b); especificação aprovada.
> 2.5: deploy na Vercel só ao fim do MVP, depois da aprovação do usuário, e feito por ele (§9).
> 2.6: a pedido do usuário, o time passa a seguir o padrão de documentação de agentes do projeto primo-resolve (estrutura, sem conteúdo de produto); criados `TEAM.md`, a regra `code-style.md` e a frente de correção rápida.
> 2.7: acesso restrito à pasta `.claude` (ADR-017); arquivos de controle em `.claude/agent-vision/`.
> 2.8: padrão único de branches (§8.9); autorizada a leitura do transcript para tokens (Q7).
> 2.9: projeto único em npm, sem monorepo nem pnpm (ADR-018); código em `src/`.
> 2.10: componentes em pasta própria, com `.tsx`, `.module.css` e `.test.tsx` (`.claude/rules/component-structure.md`).
> 2.11: pastas e arquivos de componente em minúsculo com traço (`state-badge`).
> 2.12: instalação pela interface em pasta real sai dos critérios de saída da Fase 3 e entra nos da Fase 4, porque escolher a pasta é a US-01.
> 2.14: só o `qa-engineer-agent` executa testes, e o revisor faz verificação estática; todo o time segue o design system (`docs/design/design-system.html`). Detalhe em `TEAM.md`; prevalece sobre o §8 no que divergir.
> 2.16: a pedido do usuário, uma única branch por fase (§8.9).
> 2.15: a pedido do usuário, a Fase 5 começa antes do fim da Fase 4, trazendo dela só a leitura mínima dos agentes (nome, modelo, cor e ícone). US-02 está num commit local com os testes não validados.
> 2.17: ADR-019 aceito pelo usuário: fonte real da tela Ao vivo em fatias F2 a F6; cache no IndexedDB sai da Fase 5 e vai para a Fase 6; o corte por `lastModified` o substitui (§3, Fase 5).

## 1. Documentos

| Documento | Conteúdo |
|---|---|
| [requirements.md](requirements.md) | Visão, objetivos, escopo, personas, glossário, requisitos funcionais e não funcionais, regras de negócio, restrições, premissas |
| [architecture.md](architecture.md) | Contexto e contêineres, coletor, contrato de eventos, camadas do app, modelo de domínio, telas, segurança, repositório |
| [adr/](../adr/) | Decisões de arquitetura (16 aceitas, 2 descartadas) |
| [user-stories/](../user-stories/) | 7 épicos e 24 histórias com critérios de aceite |
| Este arquivo | Fases, entregas, critérios de saída, rastreabilidade, riscos, verificação e time de agentes de desenvolvimento |

## 2. Resumo da solução
- Site estático (React + TypeScript), sem backend, a ser hospedado na Vercel ao fim do MVP (ADR-015, §9); abre no Chrome ou Edge e lê somente a pasta `.claude` do projeto pela File System Access API (ADR-017).
- Um coletor Node.js sem dependências, instalado pelo próprio app como hook do Claude Code, grava eventos sem conteúdo sensível em `.claude/agent-vision/events/`.
- Um Web Worker lê os eventos de forma incremental e reconstrói as sessões: árvore de chamadas, sequência do orquestrador por pedido, tokens e estados.
- Domínio puro e testado primeiro; interface com design system próprio.

## 3. Fases

Cada fase só começa quando a anterior cumpre os critérios de saída. Ao fim de cada fase este documento é atualizado.

### Fase 0: spike de validação técnica
**Objetivo:** confirmar as premissas P-01 a P-06 em ambiente neutro, antes de investir em código de produto.
- Criar do zero um projeto sandbox (`sandbox/`) com um time sintético mínimo: orquestrador e três agentes fictícios (ex.: `alpha`, `beta`, `gamma`).
- Registrar hooks manualmente com um script descartável que grava o payload bruto de cada hook.
- Exercitar: sessão simples, agentes em paralelo, agente em segundo plano, subagente chamando subagente, sessão interrompida, pasta não confiável.
- Repetir em Windows e Linux (P-06).
- Anonimizar os payloads e salvá-los como fixtures iniciais.

**Entregas:** relatório `docs/refinements/phase-0-spike-report.md` (premissa, resultado, evidência); fixtures em `fixtures/hooks/`; ajustes nos requisitos e ADRs se alguma premissa falhar.
**Saída:** P-01 a P-06 confirmadas ou com alternativa registrada em ADR.

### Fase 1: aprovação da especificação e time de desenvolvimento
- Revisar `requirements.md`, `architecture.md`, ADRs e histórias com o responsável pelo produto.
- Resolver as questões em aberto (§7).
- Mudar o status dos ADRs propostos para **Aceito**.
- Criar o time de agentes de desenvolvimento (§8): `CLAUDE.md` na raiz, `.claude/settings.json` iniciando a sessão como `tech-lead-agent`, 8 agentes em `.claude/agents/`, 9 regras em `.claude/rules/` e 6 skills em `.claude/skills/`.
- Validar o time com uma história de teste (§8.8).

**Saída:** especificação aprovada; ADRs aceitos; backlog priorizado; time criado e validado.

### Fase 2: fundação do repositório
**Histórias:** US-04.
- Projeto único em npm, sem monorepo (ADR-018): `src/` (app, contrato e coletor), `e2e/`, `fixtures/` e configs na raiz.
- TypeScript strict, ESLint (com regra de fronteiras entre camadas), Prettier, Vitest, Playwright, axe-core.
- CI no GitHub Actions: lint, tipos, testes, auditoria, build.
- `vercel.json` (ADR-015): cabeçalhos `Content-Security-Policy` (com `frame-ancestors 'none'`), `X-Content-Type-Options`, `Referrer-Policy` e `Permissions-Policy`; cache `immutable` em `/assets/*` e `no-cache` em `index.html`; deploy automático por Git desativado. **Nenhum deploy nesta fase** (§9).
- Portas e adaptadores vazios (`ProjectFolder`, `Storage`, `Clock`, `EventSource`); adaptador `fs-memory` funcional.
- Design tokens, **tema claro como padrão** e escuro opcional, kit base (botão, cartão, badge, diálogo, tabela, abas).
- Shell do app: rotas em hash, navegação, detecção de navegador sem suporte, CSP em `<meta>`.
- Exportar do design system (`docs/design/`) os tokens (`tokens.md`) e as regras dos robôs (`robots.md`). As telas desenhadas substituem o protótipo de baixa fidelidade.

**Saída:** CI verde; cabeçalhos do `vercel.json` conferidos no build local (CSP presente, nenhuma requisição externa); teste E2E abre o app com pasta em memória; tokens exportados.

**Estado em 2026-12-10:** implementada e revisada; lint, tipos, formato, 115 testes, 48 E2E e build passam no Windows (verificados após a tipagem explícita e a divisão do tema em `colors.css` e `typography.css`). Auditoria sem vulnerabilidades na última execução. **Concluída:** merge na `master` pelo PR #1, com CI verde no GitHub (confirmado pelo usuário).

### Fase 3: contrato, coletor e instalação
**Histórias:** US-09 a US-13.
- Schema do contrato v1 em `src/contract` (Zod + JSON Schema gerado).
- Coletor testado: normalização, lista de campos permitidos, marca `auto`, cálculo de tokens com deduplicação, escrita em append, tratamento de erros.
- Build do coletor em arquivo único e embutido no app.
- Serviço de escrita com caminhos permitidos; mesclagem de `settings.json` (acrescentar, remover, detectar estado); prévia com diff; backup; verificação de mudança concorrente.
- Tela Monitoramento (instalar, atualizar, remover).

**Saída:** instalação e remoção testadas com fixtures de `settings.json` (vazio, inexistente, com hooks de terceiros, inválido); coletor dentro do RNF06; nenhum campo fora de RN-07 nas fixtures; teste manual com o Claude Code real, com o coletor instalado à mão, registra uma sessão completa. Na Fase 3 a instalação pela interface é provada só com pasta em memória.

**Estado em 2026-12-11:** US-12 e US-13 entregues e aprovadas (contrato v1, coletor e empacotamento); lint, tipos, formato, 256 testes, 82 E2E, build e auditoria passam no Windows. US-09 a US-11 e o coletor embutido no app entraram depois, pelo PR #2. Teste manual do coletor no Windows (Claude Code 2.1.341, Node 22.13, modo não interativo, projeto de teste isolado com os agentes do sandbox): os 8 tipos de evento, agentes em paralelo, subagente aninhado, segundo plano, pedido `auto`, nenhum erro no log e tokens iguais ao total informado pelo Claude Code (diferença 0). **Não validado:** modo interativo, interrupção, RNF06 medido na sessão real, Linux e Node 18.

### Fase 4: projetos e time
**Histórias:** US-01 a US-03, US-05 a US-08.
- Adaptador `fs-access` e persistência de handles e preferências no IndexedDB.
- Worker: protocolo de mensagens, leitura de agentes, ciclo de leitura periódica (ADR-005).
- Telas Projetos e Time; detalhe do agente; cor e ícone determinísticos; nome do orquestrador.

**Saída:** jornadas E1 e E2 passam no E2E; edição de agente refletida em ≤ 3 s no teste manual; instalação e remoção do monitoramento pela interface em uma pasta `.claude` real do sandbox, com sessão registrada em seguida.

**Estado em 2026-12-11:** US-01 entregue e aprovada, com a tela Projetos conforme o design system, a recusa da `.claude` global e a leitura UTF-8 estrita (ADR-017). 594 testes e 135 E2E passam no Windows; lint, tipos, formato, build e auditoria também. Faltam US-02, US-03 e US-05 a US-08. **Não validado:** seletor e permissão reais no Chrome ou Edge, instalação pela interface em pasta real, Linux e Edge. Pendências: texto "Nada foi gravado" quando o `settings.json` muda durante a gravação; título do diálogo de nome ainda "Adicionar projeto".

### Fase 5: ao vivo
**Histórias:** US-14 a US-17.
- Domínio testado: `projectSession` (RN-01 a RN-06), correlação `agent_call` → `agent_start`, deduplicação, tolerância a linhas inválidas; `callTree` e `callSequence`.
- Worker: leitura incremental por offset, snapshot completo para a UI (ADR-019). O cache no IndexedDB e os patches ficam para a Fase 6, depois da medição de RNF07 e RNF10; no lugar, arquivo antigo e nunca lido não é aberto (corte por `lastModified`).
- Tela Ao vivo: lista de sessões, árvore em SVG, sequência por pedido com agentes ainda não chamados, duração em curso, tokens, "sem sinal".

**Saída:** 100% de ramos em `projectSession`; RNF07 e RNF10 medidos no sandbox; jornada E5 no E2E com fixtures reproduzidas em tempo real.

**Estado em 2026-12-11:** fatia F1 (domínio: `projectSession` e leitura de linhas) entregue, com 100% de ramos na projeção. Faltam sequência e árvore, leitor incremental, leitura mínima dos agentes, worker, telas e medições. Os `e2e` da US-02 não foram validados.

**Fonte real (ADR-019), em 2026-12-11:** F2 entregue e aprovada (`application/live/live-reader.ts`, `team-names.ts` e `ports/live-worker-protocol.ts`), com 56 testes e 100% de ramos nos dois arquivos. F3 entregue e aprovada (`worker/live-loop.ts` e `live.worker.ts`), com 50 testes e 100% de linhas e ramos; o worker recusa handle que não seja `.claude` (RN-14) e vale um `open` por worker, então o adaptador da F4 usa `terminate()` e um worker novo por inscrição. F4 entregue e aprovada (`adapters/live-worker/live-worker-feed.ts`, fábrica `createLiveFeed` no catálogo e composição em `main.tsx`), com 69 testes no adaptador e 100% de linhas e ramos nele, no leitor e no `team-names`; o build gera o chunk do worker (`live.worker-*.js`, cerca de 101 kB) sem mudar a CSP. Suíte de 1071 testes, lint, tipos, formato e build passam no Windows. Faltam F5 (E2E com OPFS e medição de RNF07 e RNF10) e F6. Um projeto real aberto pelo catálogo já recebe `live`, mas isso só foi provado com fakes. **Não validado:** o Worker real no Chrome, a permissão da pasta dentro do worker, o clone do handle, a pausa pela visibilidade da aba, arquivo de nome inválido em pasta real, `src/main.tsx` (composição sem teste), tipos `Window` no lugar de `WebWorker` no worker e `list` no `fs-access` real quando `events/` não existe. **Decisões abertas:** sem teto de memória no leitor (medir no RNF10) e sem limite no nome do agente (US-05). O `security-reviewer-agent` revisou a F4 antes da validação completa do snapshot, do `try/finally` no `stop` e da guarda de `deliver`; a passada final sobre o commit da F4 não achou bloqueante. Um achado importante dessa passada continua aberto: `stopVisibility()` fica fora do `try/finally` em `stop` e no `catch` de `start()`, risco teórico hoje.

**F5 (E2E e medições), em 2026-12-11:** entregue e aprovada (`e2e/live-real.spec.ts` com 15 testes e Worker real sobre OPFS, `sandbox/measure-live.mjs` e `docs/refinements/manual-test-live-source.md`); 1071 testes e 163 E2E passam no Windows. A premissa do ADR-019 se confirmou com OPFS: o handle é clonado e a permissão vale dentro do worker; falta prová-la com pasta real em disco (roteiro manual M1 a M10, todos pendentes). **RNF07** cumpre com 8 e 500 chamadas e com 400 arquivos de histórico (p95 até 2,3 s), e fica no limite com 5.000 chamadas (p95 2,4 s, uma amostra de 3,5 s). **RNF10 não cumpre** a partir de 500 chamadas (104 tarefas acima de 50 ms, até 115 ms) nem com o histórico (até 161 ms). RNF09 e o heap do worker não foram medidos. Por isso a Fase 5 **não está concluída**: a saída exige RNF10 medido e cumprido. O ADR-020 (desempenho da tela Ao vivo, fatias F6.0 a F6.5) está proposto e aguarda a decisão do usuário. O teste E2E do estado "leitura indisponível" foi removido (projeto real agora tem `live`); o unitário `live.test.tsx` o cobre.

### Fase 5b: escritório virtual
**Histórias:** US-23, US-24.
- Cena em Canvas 2D (ADR-016): mapa gerado pelos agentes, sprites originais locais, estados dos robôs.
- Delegação: mesa de reunião, linha do chamador ao chamado, balões e etiquetas.
- Seleção sincronizada e espelho acessível em DOM.

**Saída:** jornada com pedido, duas chamadas paralelas, um subagente aninhado e um sem sinal no E2E; contraste e movimento reduzido verificados.

**Estado em 2026-12-14:** a pedido do usuário, antecipada uma prévia estática da cena (parte da US-23), antes do fim da Fase 5, só para avaliar o visual: sem commit, sem testes e sem revisão até ele aprovar. RNF10 (Fase 5) segue pendente.

### Fase 6: histórico, resumo, apresentação e diagnóstico
**Histórias:** US-18 a US-22.
- Histórico com filtros na URL; detalhe com linha do tempo em SVG.
- `summarize` no domínio; tela Resumo com gráficos SVG simples.
- Limpeza de histórico; modo apresentação; painel de diagnóstico.

**Saída:** RNF08 medido com fixture sintética de 500 sessões; jornadas E6 e E7 no E2E.

### Fase 7: endurecimento e publicação
- Auditoria de acessibilidade (axe + revisão manual com teclado e leitor de tela).
- Auditoria de privacidade: inspeção de rede em todas as telas; revisão do coletor contra RN-07.
- Testes de desempenho (RNF06 a RNF10) e roteiro manual §6 em Windows e Linux.
- Página "Como funciona" e guia de instalação.
- Arquivo de licenças de terceiros em `dist` (MIT das dependências e OFL das fontes).
- Aprovação do MVP pelo usuário; só então ele publica, seguindo o §9. Domínio definido em Q4.

**Saída:** todos os RNFs verificados; roteiro §6 aprovado; MVP aprovado pelo usuário; versão 1.0 publicada por ele (§9).

### Depois do MVP
Suporte a macOS; fluxo esperado e avaliação automática de aderência (base em ADR-008 e ADR-009, descartados por ora); outras fontes (Copilot, Codex) via novo adaptador; importação de sessões antigas; acesso de outro dispositivo e compartilhamento (exigem backend, ver ADR-001); custo em moeda; `FileSystemObserver` no lugar do polling.

## 4. Rastreabilidade

| Épico | RFs | Regras | ADRs | Fase |
|---|---|---|---|---|
| E1 Projetos | RF01–RF04 | RN-14 | 001, 003, 017 | 2, 4 |
| E2 Time | RF05–RF09 | RN-06, RN-12 | 005, 011 | 4 |
| E3 Monitoramento | RF10–RF13 | RN-09, RN-10, RN-14 | 002, 013, 017 | 3 |
| E4 Coleta | RF14–RF17 | RN-03, RN-04, RN-07, RN-08 | 004, 010, 013 | 3 |
| E5 Ao vivo | RF18–RF22, RF29–RF31 | RN-01 a RN-06, RN-08 | 005, 006, 014, 016 | 5, 5b |
| E6 Histórico | RF23–RF26 | RN-13 | 006 | 6 |
| E7 Apresentação e diagnóstico | RF27, RF28 | RN-11 | 011 | 6 |

## 5. Riscos

| Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|
| Claude Code muda o formato ou os nomes dos hooks | Média | Alto | Adaptador isolado no coletor; fixtures por versão; diagnóstico mostra eventos inesperados |
| Premissa da Fase 0 falha (ex.: chamador de subagente não identificável) | Média | Médio | Spike antes de tudo; árvore cai para um nível só e a decisão é registrada em ADR |
| Chrome muda regras de permissão da File System Access API | Baixa | Alto | Reautorização em um clique; adaptador fino; acompanhar notas de versão |
| Hooks não rodam em pasta não confiável | Média | Médio | Diagnóstico detecta e orienta (US-22) |
| Escrita concorrente intercala linhas de eventos | Baixa | Baixo | Escrita única por linha; leitor descarta e conta linhas inválidas |
| Histórico grande deixa a abertura lenta | Média | Médio | Cache de projeções e offsets no IndexedDB; leitura sob demanda do detalhe |
| Projeto passa a ter uso comercial (plano Hobby da Vercel não permite) | Baixa | Médio | Migrar para o plano Pro ou para a VPS Hostinger; o build não muda (ADR-015) |
| Agentes saem do escopo ou ignoram a arquitetura | Média | Médio | Escopo de escrita por agente, regras com `paths`, revisor obrigatório, validação do time (§8.8) |
| Mudança no contrato de eventos quebra a ponte entre coletor e app | Média | Alto | Contrato só muda pelo `tech-lead-agent` com consulta ao `architect-agent`; teste de contrato no CI valida coletor e app contra o mesmo schema (ADR-012) |
| Escrita em `settings.json` corrompe configuração do usuário | Baixa | Alto | Prévia, backup, verificação de mudança concorrente, testes com fixtures variadas |
| Sequência de chamadas difícil de ler em sessões longas | Média | Médio | Agrupamento por pedido, recolher grupos, protótipo validado na Fase 2 |
| Seletor do Linux esconde `.claude`, ou o usuário escolhe a pasta errada | Média | Baixo | Instrução na tela (Ctrl+H) e recusa de outro nome |

## 6. Verificação ponta a ponta (roteiro manual)

Executado no projeto sandbox da Fase 0, com os agentes `alpha`, `beta` e `gamma`.

1. Abrir o app no Chrome, adicionar a pasta `.claude` do sandbox (a raiz deve ser recusada), ver o time com os três agentes e o orquestrador; renomear o orquestrador.
2. Instalar o monitoramento; conferir na prévia e depois no arquivo que hooks pré-existentes no `settings.json` continuam iguais e que o backup existe.
3. Iniciar uma sessão pedindo uma tarefa que use `alpha` e depois `beta`; os agentes aparecem ativos em até 3 s; a árvore mostra o orquestrador na raiz; a sequência mostra `1. alpha`, `2. beta` sob o pedido 1, com descrições; `gamma` aparece em "ainda não chamados".
4. Pedir uma tarefa com `beta` e `gamma` em paralelo; ambos ativos ao mesmo tempo e marcados "em paralelo" na sequência.
5. Fazer um segundo pedido na mesma sessão; as novas chamadas aparecem num grupo "Pedido 2".
6. Pedir que um agente chame outro; a árvore mostra o segundo como filho do primeiro.
7. Interromper o Claude Code com um agente ativo; após o prazo, o agente aparece "sem sinal".
8. Comparar os tokens de uma sessão no app com a soma manual dos transcripts: diferença 0.
9. Abrir os arquivos de `events/`: nenhum prompt, resposta ou código.
10. Editar a descrição de um agente; a tela Time atualiza em até 3 s.
11. Aba Rede do DevTools aberta durante todo o roteiro: nenhuma requisição além do carregamento inicial.
12. Remover o monitoramento; `settings.json` volta a ser igual ao anterior à instalação.

## 7. Questões em aberto (decidir na Fase 1)

| # | Questão | Proposta atual |
|---|---|---|
| Q1 | Prazo para "sem sinal" e para sessão inativa | **Decidido:** 15 min e 30 min, configuráveis (RN-05, RN-02) |
| Q2 | `collector.mjs` deve ir para o git? | **Decidido:** sim, opcional |
| Q3 | Licença do projeto | **Decidido:** MIT |
| Q4 | Nome e domínio definitivos | A definir antes da Fase 7; até lá, `*.vercel.app` |
| Q5 | Mostrar custo estimado em moeda no MVP? | **Decidido:** não; só tokens |
| Q6 | Acesso de outro dispositivo ou compartilhamento entram no MVP? | **Decidido:** não; mantêm o app sem backend (ADR-001) |
| Q7 | O coletor pode ler o transcript em `~/.claude/projects/` para somar tokens? | **Decidido:** sim; única leitura fora da `.claude` do projeto (ADR-017) |

## 8. Time de agentes de desenvolvimento

O agent-vision é desenvolvido por um time de agentes do Claude Code criado para este projeto, do zero. O padrão de documentação dos agentes segue o do projeto primo-resolve (decisão do usuário, 2.6); papéis, regras e fluxo são próprios deste projeto e estão em [`TEAM.md`](../../TEAM.md). O time é criado na Fase 1 e usado da Fase 2 em diante.

### 8.1 Princípios
- **O `tech-lead-agent` é o orquestrador.** A sessão principal do Claude Code roda como ele (`claude --agent tech-lead-agent`, ou `"agent": "tech-lead-agent"` em `.claude/settings.json`), porque a delegação para os demais agentes parte da sessão principal. Ele lê a história, quebra em tarefas, delega, confere a definição de pronto, faz os commits e atualiza o plano.
- **O tech lead só coordena.** Orquestra, delega, faz commit e push aprovado; não escreve código, teste nem configuração (2.13).
- **Um dono por responsabilidade e por caminho.** A trava `.claude/hooks/guard.mjs` recusa escrita no que é de outro. Todo teste é do `qa-engineer-agent`.
- **Revisores só leem.** Os agentes de revisão não editam arquivos; devolvem achados para o dono corrigir.
- **Contexto vem dos documentos.** Os agentes citam requisitos, regras de negócio, ADRs e histórias pelos IDs (RF, RNF, RN, ADR, US) em vez de repetir o conteúdo.
- **O próprio agent-vision observa o time.** A partir da Fase 3, o monitoramento é instalado neste repositório, com `tech-lead-agent` como nome do orquestrador; as sessões de desenvolvimento viram dados reais para testar o produto.

### 8.2 Estrutura de pastas
```
agent-vision/
├── CLAUDE.md                     # visão curta do projeto, como iniciar a sessão como tech-lead-agent, links para docs/ e para as regras
├── TEAM.md                       # time, frentes de trabalho, fluxo e definição de pronto
└── .claude/
    ├── settings.json             # "agent": "tech-lead-agent" e a trava
    ├── hooks/                    # guard.mjs, trava de permissões por agente
    ├── agents/                   # um arquivo .md por agente (frontmatter: name, description, tools, model)
    ├── rules/                    # regras do projeto; as específicas usam `paths` no frontmatter para carregar só quando o arquivo editado bate
    └── skills/                   # uma pasta por skill, com SKILL.md e arquivos de apoio
```

Nomes de arquivos de `docs/` e de `.claude/` (agentes, regras e skills) seguem inglês em kebab-case curto, sem preposições (ex.: `session-execution-unit`); o conteúdo dos documentos fica em português. Agentes terminam com o sufixo `-agent`.

### 8.3 Agentes (`.claude/agents/`)

8 agentes:

| Agente | Responsabilidade | Escopo de escrita | Ferramentas | Modelo |
|---|---|---|---|---|
| `tech-lead-agent` | Orquestrar, delegar, commit, push aprovado | `docs/refinements/implementation-plan.md`, documentos do time | Read, Grep, Glob, Write, Edit, Bash, Agent (só o time) | sonnet |
| `architect-agent` | Decidir desenho, propor ADR | `docs/adr/`, `docs/refinements/architecture.md` | Read, Grep, Glob, Write, Edit | sonnet |
| `integration-engineer-agent` | Coletor, instalação, contrato de eventos e adaptador `claude-code` | `src/collector/`, `src/contract/`, `src/application/install/`, `src/adapters/claude-code/` | Read, Grep, Glob, Write, Edit, Bash | sonnet |
| `web-engineer-agent` | App, telas, worker e domínio puro | restante de `src/`, `index.html`, `docs/prototypes/` | Read, Grep, Glob, Write, Edit, Bash | sonnet |
| `qa-engineer-agent` | Todo teste (unidade, componente, coletor, instalação, E2E), axe, fixtures e roteiro §6 | `*.test.ts(x)`, `e2e/`, `fixtures/`, `sandbox/`, `vitest.setup.ts`, `manual-test-*.md` | Read, Grep, Glob, Write, Edit, Bash | sonnet |
| `devops-engineer-agent` | CI, lint, build, dependências; não faz deploy | `.github/`, `scripts/`, configs da raiz, `vercel.json` | Read, Grep, Glob, Write, Edit, Bash | sonnet |
| `code-reviewer-agent` | Revisar e rodar a verificação | nenhum | Read, Grep, Glob, Bash | sonnet |
| `security-reviewer-agent` | Revisar privacidade e segurança | nenhum | Read, Grep, Glob, Bash | sonnet |

Cada arquivo de agente traz: propósito, contexto, alma, personalidade, escopo, leitura obrigatória, guard rails, conhecimento da função, passo a passo, pronto, formato da resposta e critérios para devolver a tarefa sem concluir.

`integration-engineer-agent` e `web-engineer-agent` se encontram em dois pontos: o contrato de eventos (do `integration-engineer-agent`) e as portas da camada `application/`. Quando uma história envolve os dois (ex.: US-09, instalar monitoramento), o tech lead define primeiro a interface entre eles e depois os chama em paralelo.

Nenhum agente usa Opus. Em tarefas simples, o `tech-lead-agent` chama o agente com `model: haiku` (regra `orchestration.md`).

### 8.4 Fluxo de trabalho por história
O `tech-lead-agent` segue este fluxo para cada história (US); passos sem relação com a história são pulados.

1. **Preparar:** ler a história, os RF/RN/ADR citados e quebrar em tarefas. Se a história mexe em contrato, camada ou decisão, consultar `architect-agent` antes.
2. **Núcleo primeiro:** `integration-engineer-agent` implementa o contrato e `web-engineer-agent` o domínio, quando a história os muda.
3. **Implementar:** `integration-engineer-agent` (coletor, instalação, contrato, adaptador `claude-code`) e `web-engineer-agent` (domínio, app web e interface), em paralelo quando não dependem um do outro.
4. **Aprovação 1, implementação:** o usuário aprova o que foi feito antes dos testes de aceite.
5. **Testes:** `qa-engineer-agent` escreve todos os testes necessários (unidade, componente, coletor, instalação, E2E e axe), com um por critério Dado/Quando/Então.
6. **Aprovação 2, testes:** o usuário aprova a cobertura e os resultados antes da revisão.
7. **Revisar e corrigir:** `code-reviewer-agent` sempre; `security-reviewer-agent` em **toda** entrega do `integration-engineer-agent` e quando a mudança toca escrita em arquivos, CSP, cabeçalhos ou dependências. Achados voltam ao dono da área até não haver bloqueante; o tech lead confere a definição de pronto (§8.7).
8. **Aprovação 3, validação final:** o usuário aprova achados, correções e checklist.
9. **Fechar:** só então o tech lead faz o commit na branch da história (§8.9) e atualiza este plano. Push exige aprovação própria.

As aprovações valem para toda entrega (história ou fase), são explícitas e não se acumulam: sem elas a etapa seguinte não começa.

Infraestrutura (`devops-engineer-agent`) entra quando a história exige mudança de CI ou build, e na Fase 2 inteira.

### 8.5 Regras (`.claude/rules/`)

| Arquivo | Carrega quando | Conteúdo |
|---|---|---|
| `orchestration.md` | Sempre | Papel do `tech-lead-agent`, tabela "tarefa → agente", fluxo §8.4, quando paralelizar, como descrever a tarefa ao delegar |
| `architecture.md` | `src/**` | Camadas e fronteiras (ADR-006), portas e adaptadores, protocolo do worker |
| `domain.md` | `src/domain/**`, `src/contract/**` | Funções puras, relógio injetado, casos obrigatórios de teste, metas de cobertura (RNF24) |
| `collector.md` | `src/collector/**` | Zero dependências, sempre sair com 0, sem saída padrão, campos permitidos (RN-07), limites de tempo (RNF06) |
| `privacy-security.md` | Sempre | Nada de rede, telemetria ou conteúdo sensível; escrita só nos caminhos permitidos (RNF04); CSP |
| `ui-accessibility.md` | `src/ui/**` | Tokens em vez de valores soltos, textos só no módulo pt-BR, WCAG 2.2 AA, estado nunca só por cor |
| `testing.md` | `**/*.test.ts`, `e2e/**`, `fixtures/**` | Níveis de teste (ADR-012), fixtures só sintéticas, descrição de teste em inglês no padrão `should ... when ...` |
| `git.md` | Sempre | Padrão de branches (§8.9), Conventional Commits, PR com a US, critérios cobertos e checklist de pronto |
| `code-style.md` | `src/**`, `e2e/**`, configs, `.github/**` | Padrões de código: sem comentário, tab 4, TypeScript, nomes, dependências |
| `documentation.md` | `docs/**`, `CLAUDE.md`, `TEAM.md`, `.claude/**` | Toda decisão nova vira ADR; mudança de regra ou contrato atualiza o documento correspondente no mesmo PR |

### 8.6 Skills (`.claude/skills/`)

| Skill | Uso |
|---|---|
| `implement-story` | Roteiro completo de §8.4 para uma US, com checklist de pronto ao fim |
| `new-adr` | Modelo de ADR (Status, Contexto, Decisão, Alternativas, Consequências) e regra de numeração |
| `event-fixture` | Gerar JSONL sintético válido no contrato v1 para um cenário (paralelo, segundo plano, sem sinal, subagente aninhado) |
| `privacy-check` | Varredura de eventos e do coletor por campos fora de RN-07 e de requisições de rede no build |
| `manual-test-script` | Conduzir o roteiro §6 no sandbox e registrar o resultado |
| `close-phase` | Conferir critérios de saída da fase, atualizar este plano e a rastreabilidade |

### 8.7 Definição de pronto (usada pelo tech lead e pelos revisores)
- Critérios de aceite da história cobertos por testes automatizados e passando.
- Lint, tipos e auditoria sem erro; cobertura dentro das metas de RNF24.
- Acessível por teclado; textos em pt-BR no módulo de textos.
- `code-reviewer-agent` (e `security-reviewer-agent`, quando aplicável) sem achado bloqueante.
- Documentação atualizada quando muda contrato, regra ou decisão.
- As três aprovações do usuário (§8.4): implementação, testes e validação final.

### 8.8 Validação do time (critério de saída da Fase 1)
- Confirmar que a sessão principal inicia como `tech-lead-agent` e consegue delegar aos outros 7 agentes.
- Rodar uma história de teste curta (ex.: US-04, navegador sem suporte) do começo ao fim só com o time.
- Conferir que cada agente ficou no seu escopo, que as regras com `paths` carregaram nos arquivos certos e que a revisão bloqueou um defeito plantado de propósito.
- Ajustar descrições dos agentes quando o tech lead escolher o agente errado.

**Estado em 2026-12-10:** a sessão inicia como `tech-lead-agent` e delegou aos outros 7 (teste em modo não interativo, com os subagentes forçados para haiku). Pendentes, porque dependem do código da Fase 2: história de teste (US-04), conferência de escopo e das regras com `paths`, e o defeito plantado na revisão.

**Atualização em 2026-12-11:** na US-12, o revisor de código bloqueou o defeito plantado em cópia isolada (prompt gravado em `description`). A história de teste com a US-04 não foi refeita.

### 8.9 Padrão de branches
Toda branch fica em `feature/` e segue um único formato, ligado às fases (§3):

```
feature/phase-<fase>-<descricao>
```

| Parte | Regra |
|---|---|
| `<fase>` | número da fase do §3: `0`, `1`, `2`, `3`, `4`, `5`, `5b`, `6`, `7` |
| `<descricao>` | inglês, kebab-case, de 1 a 4 palavras, sem preposições |

Exemplos: `feature/phase-0-spike`, `feature/phase-2-foundation`, `feature/phase-3-collector-events`, `feature/phase-5b-office-scene`, `feature/phase-7-accessibility-audit`.

- Uma única branch por fase; ela nasce da `master` atualizada quando a fase começa e recebe, em commits separados, todas as histórias, entregas e correções rápidas da fase. `<descricao>` nomeia a fase. O número da história não entra no nome: vai no commit e no PR.
- Só se cria outra branch quando a fase muda, ou com pedido do usuário.
- Não existem outros prefixos (`fix/`, `chore/`, `hotfix/`); o tipo da mudança vai no Conventional Commit.
- Trabalho pós-MVP precisa ganhar número de fase neste plano antes de ter branch.

## 9. Publicação na Vercel (passo a passo, feito pelo usuário)

**Quando:** somente depois de todo o MVP implementado e **aprovado pelo usuário**. Antes disso não há deploy, nem de prévia. Nenhum agente nem o CI publicam; quem executa os passos abaixo é o usuário (ADR-015).

**Antes de começar**
- Todas as fases concluídas, CI verde no último PR mesclado na `master` e roteiro §6 aprovado.
- Conta na Vercel (plano Hobby, uso não comercial) e Node 22.

**Passos**
1. Atualizar a `master` local: `git checkout master` e `git pull`.
2. Instalar a CLI: `npm install --global vercel@68.9.0`.
3. Entrar na conta: `vercel login`.
4. Na raiz do repositório, criar e vincular o projeto: `vercel link`.
5. No painel da Vercel, em *Settings* do projeto: *Root Directory* a raiz do repositório, *Framework* Vite, *Output Directory* `dist`, Node 22.x.
6. No painel, manter **Analytics** e **Speed Insights** desligados. Não conectar o repositório Git ao projeto.
7. Baixar a configuração: `vercel pull --environment=production`.
8. Gerar o build: `vercel build --prod`.
9. Publicar: `vercel deploy --prebuilt --prod`.
10. Conferir no endereço publicado, com a aba *Network* do DevTools aberta: cabeçalhos `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy` e `Permissions-Policy` presentes; nenhuma requisição além dos arquivos do próprio site; o app abre no Chrome e no Edge.
11. Se algo falhar, voltar à versão anterior: `vercel rollback`.

A pasta `.vercel/` criada no vínculo é local e não vai para o git.
