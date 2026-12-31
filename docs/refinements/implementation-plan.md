# agent-vision: plano de implementação

> Versão 3.1 · 2026-12-15 · Status: **aprovado** (decisões D1 a D7 tomadas pelo usuário, §10.3)
> 3.1: ADR-021 aceito: nas instruções, *Salvar* basta como confirmação e a quebra de linha original é preservada.
> 3.1: decisões D1 a D7. O app passa a escrever também em `.claude/agents/<nome>.md` (instruções, US-26; RNF04 e ADR novo). US-10, US-11, US-03 (apelido e remoção) e US-08 ficam como estão por ora. Select Time só mostra o nome; toast sempre ligado; sem "Ver requisitos"; select Sessão inclui as encerradas do dia; modo demonstração mantido.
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
> 3.0: a pedido do usuário, o design system definitivo (`docs/design/`, `src/ui/tokens/`, `src/ui/assets/pixel/`) passa a ser a fonte de toda a interface. Funcionalidade sem prancha sai do plano: US-18, US-20 e US-22 descartadas, US-03 e US-08 reduzidas; US-10 e US-11, já entregues, dependem da decisão D2. Entra o alinhamento ao design system (DS1 a DS4) antes das telas restantes, e as histórias novas de cor e instruções do agente. Auditoria do que existe no §10. Os documentos `design-system.html`, `design-plan.md`, `tokens.md`, `robots.md` e `ao-vivo-layout.html` foram substituídos.
> 2.17: ADR-019 aceito pelo usuário: fonte real da tela Ao vivo em fatias F2 a F6; cache no IndexedDB sai da Fase 5 e vai para a Fase 6; o corte por `lastModified` o substitui (§3, Fase 5).

## 1. Documentos

| Documento | Conteúdo |
|---|---|
| [requirements.md](requirements.md) | Visão, objetivos, escopo, personas, glossário, requisitos funcionais e não funcionais, regras de negócio, restrições, premissas |
| [architecture.md](architecture.md) | Contexto e contêineres, coletor, contrato de eventos, camadas do app, modelo de domínio, telas, segurança, repositório |
| [adr/](../adr/) | Decisões de arquitetura (16 aceitas, 2 descartadas) |
| [user-stories/](../user-stories/) | 7 épicos e 24 histórias com critérios de aceite (a revisar pelo §10.4: 3 descartadas, 2 reduzidas, 2 novas) |
| [design/](../design/README.md) | Design system: componentes, telas, cena, robôs e pranchas (`reference/`); tokens em `src/ui/tokens/` e arte em `src/ui/assets/pixel/` |
| Este arquivo | Fases, entregas, critérios de saída, rastreabilidade, riscos, verificação e time de agentes de desenvolvimento |

## 2. Resumo da solução
- Site estático (React + TypeScript), sem backend, a ser hospedado na Vercel ao fim do MVP (ADR-015, §9); abre no Chrome ou Edge e acessa a pasta `agent-vision/` do projeto pela File System Access API (a raiz só para configurar e remover).
- Um coletor Node.js sem dependências, instalado pelo próprio app como hook do Claude Code, grava eventos sem conteúdo sensível em `agent-vision/events/`.
- Um Web Worker lê os eventos de forma incremental e reconstrói as sessões: árvore de chamadas, sequência do orquestrador por pedido, tokens e estados.
- Domínio puro e testado primeiro; interface transcrita do design system aprovado (`docs/design/`): telas Projetos, Instalação, Ao vivo, Time, Resumo, Apresentação, Navegador sem suporte e Estados. Tela sem prancha não existe no MVP.

## 3. Fases

Cada fase só começa quando a anterior cumpre os critérios de saída. Ao fim de cada fase este documento é atualizado.

> Desde 2026-12-30 há só testes unitários e de aceitação, em memória. Menções a E2E, `e2e/` e axe nas fases abaixo são registro do que foi feito; nas fases por fazer, o critério é coberto por teste de aceitação ou conferência manual.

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
- Exportar do design system os tokens e as regras dos robôs (feito na época em `tokens.md` e `robots.md`; desde 3.0, `src/ui/tokens/` e `docs/design/robos.md`). As telas desenhadas substituem o protótipo de baixa fidelidade.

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

**Em 3.0:** a prancha Instalacao só cobre instalar. Atualizar o coletor (US-10) e remover o monitoramento (US-11), já entregues, ficam sem tela no design system; por decisão D2, o código fica como está por ora, sem trabalho novo.

### Alinhamento ao design system (DS), transversal
**Por quê:** o código das Fases 2 a 5 foi feito sobre o design anterior. O `design:check` aponta 100 erros (98 no tema antigo, 2 `outline: none`) e o kit, a navegação, a identidade do agente e a cena divergem das pranchas (§10.2). Vem antes de qualquer tela restante, na branch da fase em curso (`feature/phase-5-session-projection`), em commits separados por entrega. Cada entrega segue o fluxo da história.
- **DS1, tokens:** `src/ui/tokens/tokens.css` passa a ser a única fonte; todos os CSS Modules migram de `--color-*` e afins para os nomes do design system; `colors.css` e as cores de `agents.css` saem; `robot-sprite.ts` usa `tokens.ts`; foco nos 2 lugares com `outline: none`; teste de contraste passa a ler `tokens.css`. CI ganha `npm run design:check` antes do build. Dono: `web-engineer-agent`; CI: `devops-engineer-agent`.
- **DS2, kit:** `src/ui/kit/` conforme `docs/design/componentes.md` e pranchas Componentes 1 e 2, nos dois temas e nos cinco estados: botão (36, quatro variantes), botão-ícone, abas, select, chip contador, tag, badge de estado, cartão de agente, avatar-robô (cabeças de `cabecas.svg` em 20/40/60), item da barra lateral, item de feed, item de sequência, nó da árvore, tabela, skeleton, estado vazio, popover do agente, toast "ding!", tooltip e diálogo de confirmação.
- **DS3, casca** (parcial):
  - Feito em 2026-12-29: as abas Histórico e Monitoramento saíram da navegação, que ficou com Ao vivo · Time · Resumo; as rotas `historico` e `sessao/:sid` foram removidas; na Ao vivo sem sessão ativa, o link "Ver histórico" virou "Trocar de projeto", que leva à lista de projetos. A tela Monitoramento continua, sem aba, acessível pelo link "Configurar monitoramento" do cartão do projeto, entre outros acessos já existentes.
  - Pendente: conferir com a prancha o cabeçalho de 52 com marca, abas e tema, que já existe no código; Instalação aberta pelo estado do projeto (prancha Instalacao); estados vazios e de erro da prancha Estados ("Trocar de projeto" ainda é um link simples, não um botão).
- **DS4, identidade do agente:** `domain/agent-look.ts` reproduz `src/ui/tokens/agents.ts`: FNV-1a do nome para a cor, de `nome#robo` para uma das 12 variações, colisão no time anda para a próxima cor livre, escolha do usuário vence; orquestrador fora da paleta (dourado). Teste prova igualdade com `agents.ts`.

**DS1 entregue em 2026-12-15**, com 10 tokens novos criados a pedido do usuário (`--backdrop`, `--scene-*`, `--robot-*`), que precisam existir também no Claude Design para sobreviver à próxima exportação. Junto entraram o foco na cena rolável e as chamadas paralelas empilhadas na Sequência (decisão do usuário, US-15). Pendências:
- anel de foco da cena quase invisível em 1280×800 (WCAG 2.4.7);
- prévia da instalação tem checkboxes de `.gitignore` que a prancha Instalacao não desenha;
- diálogo "Adicionar projeto" não tem prancha;
- cena trava em escala 2x; `telas/ao-vivo.md` pede 2x, 1,5x, 1,25x ou 1x;
- tamanhos de fonte em px não seguem a fonte padrão do navegador;
- asserções a estreitar em `colors.test.ts:69`, `live.spec.ts:260` e `live-real.spec.ts:187`.

**DS2 entregue em 2026-12-15**, com 1543 testes e 181 E2E no Windows. Fechado a pedido do usuário com o **P9 não validado**: o `design-reviewer-agent` não estava registrado na sessão, e a comparação com as pranchas nos dois temas está pendente. Depois dele, a pedido do usuário, a Fase 5b passa à frente do DS3, do DS4 e da tela Ao vivo. Pendências:
- revisão do kit contra as pranchas (P9);
- na tela que usar o componente: setas no nó da árvore, região `aria-live` persistente para toast e skeleton, E2E de popover, toast e tooltip;
- popover consome Esc e Tab se o foco cair no `body` com um modal aberto por cima;
- `--size-row` sem uso em `theme/base.css` e prop `labelled` do avatar sem uso em produção;
- lista aberta do select sem desenho; cabeça do orquestrador sem a versão com coroa (DS4);
- `kit/diff-view` diverge de `componentes.md`.

**Saída:** `design:check` com 0 erros no CI; kit comparado com as pranchas nos dois temas pelo `design-reviewer-agent`; telas já entregues (Projetos, Navegador sem suporte, Instalação, Ao vivo) sem regressão nos E2E.

### Fase 4: projetos e time
**Histórias:** US-01 a US-03, US-05 a US-07, US-25 e US-26 (novas). US-08 e a parte de apelido e remoção da US-03 ficam suspensas, sem implementação, até nova decisão (D2).
**Pranchas:** Projetos, Navegador, Instalacao, Time, Estados.
- Adaptador `fs-access` e persistência de handles e preferências no IndexedDB.
- Worker: protocolo de mensagens, leitura de agentes, ciclo de leitura periódica (ADR-005).
- Tela Projetos como a prancha: prédio em pixel art 4×, um andar por projeto (cartão 640×84), badge ou ação à direita (Ao vivo, Sem sessão, Reautorizar), botão *Abrir escritório* de 44. US-01 e US-04, já entregues, são realinhadas.
- US-03 só com listar e trocar de projeto nesta fase; apelido e remoção suspensos (D2).
- Tela Time como a prancha: faixa do orquestrador 936×118, cartões 304×176 em 3 colunas, cartão inválido com *Copiar caminho* (US-07), painel de detalhe 400 com descrição, tags de modelo e ferramentas. Sem busca.
- US-25, cor do agente: seletor de 12 cores no detalhe; a escolha fica no IndexedDB, por projeto, e não altera o arquivo do agente.
- US-26, instruções do agente: campo de 360×256 com leitura, edição e sem permissão; grava em `.claude/agents/<nome>.md` só com clique em *Salvar* ou `Ctrl+S`, e não sobrescreve se o arquivo mudou no disco (estado "Conflito de edição"). Aceita pelo usuário (D1, ADR-021 aceito): *Salvar* basta, sem diálogo, e a quebra de linha original é preservada. Envolve `web-engineer-agent` (tela) e a porta de escrita em `agents/`, definida antes.
- Tela Navegador sem suporte sem o botão "Ver requisitos" (D5).
- Instalação como a prancha: cinco passos e diálogo com o diff; caminhos e hooks reais (ADR-002, ADR-017), não os de exemplo.

**Saída:** jornadas E1 e E2 passam no E2E; telas iguais às pranchas nos dois temas, revisadas pelo `design-reviewer-agent`; edição de agente refletida em ≤ 3 s no teste manual; instalação e remoção do monitoramento pela interface em uma pasta `.claude` real do sandbox, com sessão registrada em seguida.

**Estado em 2026-12-11:** US-01 entregue e aprovada, com a tela Projetos conforme o design system, a recusa da `.claude` global e a leitura UTF-8 estrita (ADR-017). 594 testes e 135 E2E passam no Windows; lint, tipos, formato, build e auditoria também. Faltam US-02, US-03 e US-05 a US-08. **Não validado:** seletor e permissão reais no Chrome ou Edge, instalação pela interface em pasta real, Linux e Edge. Pendências: texto "Nada foi gravado" quando o `settings.json` muda durante a gravação; título do diálogo de nome ainda "Adicionar projeto".

### Fase 5: ao vivo
**Histórias:** US-14 a US-17.
- Domínio testado: `projectSession` (RN-01 a RN-06), correlação `agent_call` → `agent_start`, deduplicação, tolerância a linhas inválidas; `callTree` e `callSequence`.
- Worker: leitura incremental por offset, snapshot completo para a UI (ADR-019). O cache no IndexedDB e os patches ficam para a Fase 6, depois da medição de RNF07 e RNF10; no lugar, arquivo antigo e nunca lido não é aberto (corte por `lastModified`).
- Tela Ao vivo como as pranchas Main e AoVivoEscuro (`docs/design/telas/ao-vivo.md`): barra de filtros de 64 com select Projeto, botão não clicável com o nome do time (D3) e select Sessão com as sessões em andamento e as encerradas do dia (D6) e chips contadores que filtram o time; barra lateral agrupada por estado (Ativos, Aguardando, Sem sinal, Concluídos, Nunca chamados); palco com a cena; feed de atividade (148 ou 124); painel com abas Árvore e Sequência sobre o mesmo pedido, com "Ainda não chamados"; popover do agente com tokens; toast "ding!" sempre ligado (D4); região `aria-live`; duas faixas de largura (1280 a 1399 e 1400 ou mais).
- O que existe hoje em `ui/viz/` (lista do time, árvore, sequência, detalhe da chamada) é refeito sobre o kit do DS2, com os textos da prancha (Ativo, Sem sinal, Nunca chamado).

**Saída:** 100% de ramos em `projectSession`; RNF07 e RNF10 medidos no sandbox; jornada E5 no E2E com fixtures reproduzidas em tempo real; tela igual às pranchas nas duas faixas e nos dois temas.

**Estado em 2026-12-11:** fatia F1 (domínio: `projectSession` e leitura de linhas) entregue, com 100% de ramos na projeção. Faltam sequência e árvore, leitor incremental, leitura mínima dos agentes, worker, telas e medições. Os `e2e` da US-02 não foram validados.

**Fonte real (ADR-019), em 2026-12-11:** F2 entregue e aprovada (`application/live/live-reader.ts`, `team-names.ts` e `ports/live-worker-protocol.ts`), com 56 testes e 100% de ramos nos dois arquivos. F3 entregue e aprovada (`worker/live-loop.ts` e `live.worker.ts`), com 50 testes e 100% de linhas e ramos; o worker recusa handle que não seja `.claude` (RN-14) e vale um `open` por worker, então o adaptador da F4 usa `terminate()` e um worker novo por inscrição. F4 entregue e aprovada (`adapters/live-worker/live-worker-feed.ts`, fábrica `createLiveFeed` no catálogo e composição em `main.tsx`), com 69 testes no adaptador e 100% de linhas e ramos nele, no leitor e no `team-names`; o build gera o chunk do worker (`live.worker-*.js`, cerca de 101 kB) sem mudar a CSP. Suíte de 1071 testes, lint, tipos, formato e build passam no Windows. Faltam F5 (E2E com OPFS e medição de RNF07 e RNF10) e F6. Um projeto real aberto pelo catálogo já recebe `live`, mas isso só foi provado com fakes. **Não validado:** o Worker real no Chrome, a permissão da pasta dentro do worker, o clone do handle, a pausa pela visibilidade da aba, arquivo de nome inválido em pasta real, `src/main.tsx` (composição sem teste), tipos `Window` no lugar de `WebWorker` no worker e `list` no `fs-access` real quando `events/` não existe. **Decisões abertas:** sem teto de memória no leitor (medir no RNF10) e sem limite no nome do agente (US-05). O `security-reviewer-agent` revisou a F4 antes da validação completa do snapshot, do `try/finally` no `stop` e da guarda de `deliver`; a passada final sobre o commit da F4 não achou bloqueante. Um achado importante dessa passada continua aberto: `stopVisibility()` fica fora do `try/finally` em `stop` e no `catch` de `start()`, risco teórico hoje.

**F5 (E2E e medições), em 2026-12-11:** entregue e aprovada (`e2e/live-real.spec.ts` com 15 testes e Worker real sobre OPFS, `sandbox/measure-live.mjs` e `docs/refinements/manual-test-live-source.md`); 1071 testes e 163 E2E passam no Windows. A premissa do ADR-019 se confirmou com OPFS: o handle é clonado e a permissão vale dentro do worker; falta prová-la com pasta real em disco (roteiro manual M1 a M10, todos pendentes). **RNF07** cumpre com 8 e 500 chamadas e com 400 arquivos de histórico (p95 até 2,3 s), e fica no limite com 5.000 chamadas (p95 2,4 s, uma amostra de 3,5 s). **RNF10 não cumpre** a partir de 500 chamadas (104 tarefas acima de 50 ms, até 115 ms) nem com o histórico (até 161 ms). RNF09 e o heap do worker não foram medidos. Por isso a Fase 5 **não está concluída**: a saída exige RNF10 medido e cumprido. O ADR-020 (desempenho da tela Ao vivo, fatias F6.0 a F6.5) está proposto e aguarda a decisão do usuário. O teste E2E do estado "leitura indisponível" foi removido (projeto real agora tem `live`); o unitário `live.test.tsx` o cobre.

### Fase 5b: escritório virtual
**Histórias:** US-23, US-24.
- Cena em Canvas 2D (ADR-016) conforme `docs/design/cena.md` e a prancha Cena: mapa lógico 550×350 com a geometria aprovada (9 baias 86×84 em 3×3, divisória em x 322, sala de reunião e sala de descanso), escala inteira ou meia, centrada no palco.
- Arte só a exportada (`src/ui/assets/pixel/`): atlas PNG e JSON de frames gerados no build (`devops-engineer-agent`), paleta do robô derivada da cor do agente (`assets/pixel/README.md`), cena de dia e de noite. A arte própria de `src/ui/assets/office/` e o desenho de `office-map.ts` e `draw-office.ts` são substituídos.
- Tabela evento → cena de `cena.md`: luzes, post-it no quadro de pedidos (cinza quando `auto`), robô vai à mesa de reunião, linha tracejada na cor do agente, etiqueta com ícone, texto e cronômetro, ✓ e volta à copa, sem sinal no nicho de carga.
- Seleção sincronizada e espelho acessível em DOM.

**Saída:** jornada com pedido, duas chamadas paralelas, um subagente aninhado e um sem sinal no E2E; contraste e movimento reduzido verificados.

**Estado em 2026-12-14:** a pedido do usuário, antecipada uma prévia estática da cena (parte da US-23), antes do fim da Fase 5, só para avaliar o visual. Ela entrou nos commits `dd0e96e` e `2524016`, sem testes nem revisão, com arte própria. **Em 3.0** é substituída pela cena do design system (geometria de `cena.md` e arte de `src/ui/assets/pixel/`).

**Fatia 1 entregue em 2026-12-15**, na branch da Fase 5: escritório do design system na tela Ao vivo, com orquestrador, robôs por estado e etiquetas; 1677 testes e 193 E2E no Windows. Decisões do usuário: cenas de dia e de noite sem robôs, derivadas do export (noite com as cadeiras da reunião), a levar ao Claude Design antes da próxima exportação; `orchestrator.svg` e `seated-chair.svg` recortados da arte original em `ui/scene/`; SVG desenhado com `Path2D`, sem atlas PNG; teto de 9 sentados, 10 na copa e 2 sem sinal, com o excedente só nos painéis. Faltam as fatias 2 (linha de delegação, cronômetro, monitor aceso), 3 (seleção pelo robô), 4 (caminhada em câmera lenta, pedida pelo usuário) e 5 (post-its, orquestrador aguardando, noite), que vêm depois da tela Ao vivo nova, do DS3 e do DS4, nessa ordem, a pedido do usuário. Pendências: P9 não validado; busca de posição das etiquetas sem limite de passos; `e2e/collector-failures.spec.ts:142` instável por tempo.

### Fase 6: resumo e apresentação
**Histórias:** US-19, US-21. **Descartadas (sem prancha):** US-18 (histórico e detalhe com replay), US-20 (limpar histórico), US-22 (diagnóstico).
- `summarize` no domínio; tela Resumo como a prancha: select de período, quatro KPIs (sessões, chamadas, tokens, sem sinal), barras de chamadas e de tokens por agente em DOM ou SVG próprio, bloco "Nunca chamados".
- Modo apresentação como a prancha (1920×1080, escala de fonte própria); entrada pela rota `?apresentacao=1`, sem botão na barra da Ao vivo.
- O cache no IndexedDB (ADR-019) só entra se o Resumo não cumprir RNF08 com 500 sessões.

**Saída:** RNF08 medido no Resumo com fixture sintética de 500 sessões; jornadas de US-19 e US-21 no E2E; telas iguais às pranchas.

### Fase 7: endurecimento e publicação
- Auditoria de acessibilidade (axe + revisão manual com teclado e leitor de tela).
- Auditoria de privacidade: inspeção de rede em todas as telas; revisão do coletor contra RN-07.
- Testes de desempenho (RNF06 a RNF10) e roteiro manual §6 em Windows e Linux.
- Revisão final de todas as telas contra as pranchas, nos dois temas, em 1280, 1440 e 1920 px (`design-reviewer-agent`).
- Arquivo de licenças de terceiros em `dist` (MIT das dependências e OFL das fontes).
- Aprovação do MVP pelo usuário; só então ele publica, seguindo o §9. Domínio definido em Q4.

**Saída:** todos os RNFs verificados; roteiro §6 aprovado; MVP aprovado pelo usuário; versão 1.0 publicada por ele (§9).

### Depois do MVP
Telas sem prancha, se o design system as desenhar: histórico com replay, limpeza de histórico, diagnóstico, página "Como funciona". Suporte a macOS; fluxo esperado e avaliação automática de aderência (base em ADR-008 e ADR-009, descartados por ora); outras fontes (Copilot, Codex) via novo adaptador; importação de sessões antigas; acesso de outro dispositivo e compartilhamento (exigem backend, ver ADR-001); custo em moeda; `FileSystemObserver` no lugar do polling.

## 4. Rastreabilidade

| Épico | RFs | Regras | ADRs | Fase |
|---|---|---|---|---|
| Design system | RNF02, RNF19–RNF22, RNF30 | — | 011, 016 | DS |
| E1 Projetos | RF01–RF04 (RF03 reduzido) | RN-14 | 001, 003, 017 | 2, 4 |
| E2 Time | RF05–RF08, cor e instruções (novos); RF09 descartado | RN-06, RN-12 | 005, 011 | 4 |
| E3 Monitoramento | RF10–RF13 | RN-09, RN-10, RN-14 | 002, 013, 017 | 3 |
| E4 Coleta | RF14–RF17 | RN-03, RN-04, RN-07, RN-08 | 004, 010, 013 | 3 |
| E5 Ao vivo | RF18–RF22, RF29–RF31 | RN-01 a RN-06, RN-08 | 005, 006, 014, 016 | 5, 5b |
| E6 Resumo | RF25; RF23, RF24 e RF26 descartados | RN-13 | 006 | 6 |
| E7 Apresentação | RF27; RF28 descartado | RN-11 | 011 | 6 |

## 5. Riscos

| Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|
| Claude Code muda o formato ou os nomes dos hooks | Média | Alto | Adaptador isolado no coletor; fixtures por versão; log de erros do coletor |
| Premissa da Fase 0 falha (ex.: chamador de subagente não identificável) | Média | Médio | Spike antes de tudo; árvore cai para um nível só e a decisão é registrada em ADR |
| Chrome muda regras de permissão da File System Access API | Baixa | Alto | Reautorização em um clique; adaptador fino; acompanhar notas de versão |
| Hooks não rodam em pasta não confiável | Média | Médio | Passo "Primeiro evento" da Instalação e estado "Sem sessão ativa" orientam; diagnóstico saiu do MVP |
| Escrita concorrente intercala linhas de eventos | Baixa | Baixo | Escrita única por linha; leitor descarta e conta linhas inválidas |
| Muitas sessões deixam o Resumo lento | Média | Médio | Medir RNF08 no Resumo; cache de projeções no IndexedDB só se não cumprir |
| Prancha contradiz requisito (caminhos `.agent-vision/`, pasta raiz, hooks de exemplo) | Alta | Médio | Hierarquia em `.claude/rules/design-system.md`: requisito, RN e ADR prevalecem; dado de prancha é exemplo |
| Código já entregue diverge do design system | Certa | Médio | Alinhamento DS1 a DS4 antes das telas restantes; `design:check` no CI; `design-reviewer-agent` obrigatório |
| Projeto passa a ter uso comercial (plano Hobby da Vercel não permite) | Baixa | Médio | Migrar para o plano Pro ou para a VPS Hostinger; o build não muda (ADR-015) |
| Agentes saem do escopo ou ignoram a arquitetura | Média | Médio | Escopo de escrita por agente, regras com `paths`, revisor obrigatório, validação do time (§8.8) |
| Mudança no contrato de eventos quebra a ponte entre coletor e app | Média | Alto | Contrato só muda pelo `tech-lead-agent` com consulta ao `architect-agent`; teste de contrato no CI valida coletor e app contra o mesmo schema (ADR-012) |
| Escrita em `settings.local.json` corrompe configuração do usuário | Baixa | Alto | Prévia, cópia temporária, verificação de mudança concorrente, testes com fixtures variadas |
| Sequência de chamadas difícil de ler em sessões longas | Média | Médio | Agrupamento por pedido, recolher grupos, protótipo validado na Fase 2 |
| O usuário escolhe a pasta errada em vez da raiz | Média | Baixo | Instrução na tela e recusa da `.claude`, da `agent-vision/` e da pasta global |

## 6. Verificação ponta a ponta (roteiro manual)

Executado no projeto sandbox da Fase 0, com os agentes `alpha`, `beta` e `gamma`.

1. Abrir o app no Chrome, adicionar o projeto pela pasta raiz do sandbox (a `.claude` deve ser recusada), ver o time com os três agentes e o orquestrador; trocar a cor de um agente e conferir a mesma cor na cena, no feed e no Resumo.
2. Configurar; conferir na prévia e depois no arquivo que hooks pré-existentes no `.claude/settings.local.json` continuam iguais, que o `settings.json` não mudou e que a cópia foi apagada.
3. Iniciar uma sessão pedindo uma tarefa que use `alpha` e depois `beta`; os agentes aparecem ativos em até 3 s; a árvore mostra o orquestrador na raiz; a sequência mostra `1. alpha`, `2. beta` sob o pedido 1, com descrições; `gamma` aparece em "ainda não chamados".
4. Pedir uma tarefa com `beta` e `gamma` em paralelo; ambos ativos ao mesmo tempo e marcados "em paralelo" na sequência.
5. Fazer um segundo pedido na mesma sessão; as novas chamadas aparecem num grupo "Pedido 2".
6. Pedir que um agente chame outro; a árvore mostra o segundo como filho do primeiro.
7. Interromper o Claude Code com um agente ativo; após o prazo, o agente aparece "sem sinal".
8. Comparar os tokens de uma sessão no app com a soma manual dos transcripts: diferença 0.
9. Abrir os arquivos de `events/`: nenhum prompt, resposta ou código.
10. Editar a descrição de um agente; a tela Time atualiza em até 3 s.
11. Aba Rede do DevTools aberta durante todo o roteiro: nenhuma requisição além do carregamento inicial.
12. Remover o monitoramento; `settings.local.json` volta a ter o conteúdo anterior à instalação.
13. Comparar cada tela com a prancha, nos dois temas, em 1280 e 1440 px.
14. Conferir acessibilidade (axe no navegador, teclado e leitor de tela), a CSP e os cabeçalhos; não há verificação automática.

## 7. Questões em aberto (decidir na Fase 1)

| # | Questão | Proposta atual |
|---|---|---|
| Q1 | Prazo para "sem sinal" e para sessão inativa | **Decidido:** 15 min e 30 min, configuráveis (RN-05, RN-02) |
| Q2 | `collector.mjs` deve ir para o git? | **Revisto em 2026-12-30:** não; o `.gitignore` de `agent-vision/` ignora tudo (RN-10) |
| Q3 | Licença do projeto | **Decidido:** MIT |
| Q4 | Nome e domínio definitivos | A definir antes da Fase 7; até lá, `*.vercel.app` |
| Q5 | Mostrar custo estimado em moeda no MVP? | **Decidido:** não; só tokens |
| Q6 | Acesso de outro dispositivo ou compartilhamento entram no MVP? | **Decidido:** não; mantêm o app sem backend (ADR-001) |
| Q7 | O coletor pode ler o transcript em `~/.claude/projects/` para somar tokens? | **Decidido:** sim; única leitura fora do projeto (ADR-017) |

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

9 agentes:

| Agente | Responsabilidade | Escopo de escrita | Ferramentas | Modelo |
|---|---|---|---|---|
| `tech-lead-agent` | Orquestrar, delegar, commit, push aprovado | `docs/refinements/implementation-plan.md`, documentos do time | Read, Grep, Glob, Write, Edit, Bash, Agent (só o time) | sonnet |
| `architect-agent` | Decidir desenho, propor ADR | `docs/adr/`, `docs/refinements/architecture.md` | Read, Grep, Glob, Write, Edit | sonnet |
| `integration-engineer-agent` | Coletor, instalação, contrato de eventos e adaptador `claude-code` | `src/collector/`, `src/contract/`, `src/application/install/`, `src/adapters/claude-code/` | Read, Grep, Glob, Write, Edit, Bash | sonnet |
| `web-engineer-agent` | App, telas, worker e domínio puro | restante de `src/`, `index.html`, `docs/prototypes/` | Read, Grep, Glob, Write, Edit, Bash | sonnet |
| `qa-engineer-agent` | Todo teste (unitário e de aceitação), fixtures e roteiro §6 | `*.test.ts(x)`, `fixtures/`, `sandbox/`, `vitest.setup.ts`, `manual-test-*.md` | Read, Grep, Glob, Write, Edit, Bash | sonnet |
| `devops-engineer-agent` | CI, lint, build, dependências; não faz deploy | `.github/`, `scripts/`, configs da raiz, `vercel.json` | Read, Grep, Glob, Write, Edit, Bash | sonnet |
| `code-reviewer-agent` | Revisar e rodar a verificação | nenhum | Read, Grep, Glob, Bash | sonnet |
| `security-reviewer-agent` | Revisar privacidade e segurança | nenhum | Read, Grep, Glob, Bash | sonnet |
| `design-reviewer-agent` | Revisar fidelidade ao design system e rodar `design:check` (3.0) | nenhum | Read, Grep, Glob, Bash | sonnet |

Cada arquivo de agente traz: propósito, contexto, alma, personalidade, escopo, leitura obrigatória, guard rails, conhecimento da função, passo a passo, pronto, formato da resposta e critérios para devolver a tarefa sem concluir.

`integration-engineer-agent` e `web-engineer-agent` se encontram em dois pontos: o contrato de eventos (do `integration-engineer-agent`) e as portas da camada `application/`. Quando uma história envolve os dois (ex.: US-09, instalar monitoramento), o tech lead define primeiro a interface entre eles e depois os chama em paralelo.

Nenhum agente usa Opus. Em tarefas simples, o `tech-lead-agent` chama o agente com `model: haiku` (regra `orchestration.md`).

### 8.4 Fluxo de trabalho por história
O `tech-lead-agent` segue este fluxo para cada história (US); passos sem relação com a história são pulados.

1. **Preparar:** ler a história, os RF/RN/ADR citados e quebrar em tarefas. Se a história mexe em contrato, camada ou decisão, consultar `architect-agent` antes.
2. **Núcleo primeiro:** `integration-engineer-agent` implementa o contrato e `web-engineer-agent` o domínio, quando a história os muda.
3. **Implementar:** `integration-engineer-agent` (coletor, instalação, contrato, adaptador `claude-code`) e `web-engineer-agent` (domínio, app web e interface), em paralelo quando não dependem um do outro.
4. **Aprovação 1, implementação:** o usuário aprova o que foi feito antes dos testes de aceite.
5. **Testes:** `qa-engineer-agent` escreve todos os testes necessários (unitários e de aceitação), com um por critério Dado/Quando/Então.
6. **Aprovação 2, testes:** o usuário aprova a cobertura e os resultados antes da revisão.
7. **Revisar e corrigir:** `code-reviewer-agent` sempre; `design-reviewer-agent` em toda entrega que toque `src/ui/`, `index.html` ou a cena; `security-reviewer-agent` em **toda** entrega do `integration-engineer-agent` e quando a mudança toca escrita em arquivos, CSP, cabeçalhos ou dependências. Achados voltam ao dono da área até não haver bloqueante; o tech lead confere a definição de pronto (§8.7).
8. **Aprovação 3, validação final:** o usuário aprova achados, correções e checklist.
9. **Fechar:** só então o tech lead atualiza este plano e faz o commit e o push na branch da fase (§8.9). A aprovação 3 autoriza os dois.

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
| `testing.md` | `**/*.test.ts`, `fixtures/**` | Níveis de teste (ADR-012), fixtures só sintéticas, descrição de teste em inglês no padrão `should ... when ...` |
| `git.md` | Sempre | Padrão de branches (§8.9), Conventional Commits, PR com a US, critérios cobertos e checklist de pronto |
| `code-style.md` | `src/**`, configs, `.github/**` | Padrões de código: sem comentário, tab 4, TypeScript, nomes, dependências |
| `design-system.md` | `src/ui/**`, `docs/design/**`, `index.html` | Fonte do design, pranchas por tela, hierarquia de conflitos, verificação |
| `component-structure.md` | `src/ui/**` | Componente em pasta própria, nomes em minúsculo com traço |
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
| `design-system` | Regras do design system e onde está cada medida; carregada antes de todo trabalho de interface (3.0) |

### 8.7 Definição de pronto (usada pelo tech lead e pelos revisores)
- Critérios de aceite da história cobertos por testes automatizados e passando.
- Lint, tipos e auditoria sem erro; cobertura dentro das metas de RNF24.
- Acessível por teclado; textos em pt-BR no módulo de textos.
- Tela fiel à prancha, `npm run design:check` sem erro e `design-reviewer-agent` sem bloqueante (P9).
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

## 10. Design system definitivo e auditoria (2026-12-15)

### 10.1 O que entrou
| Origem no pacote | Destino | Dono |
|---|---|---|
| `docs/design/` (README, `componentes.md`, `cena.md`, `robos.md`, `telas/`, 15 pranchas em `reference/`) | `docs/design/` | design system; mudança com aprovação do usuário |
| `src/ui/tokens/` (`tokens.css`, `tokens.ts`, `agents.ts`) | `src/ui/tokens/`, cópia exata, fora do Prettier e do ESLint | exportado; não se edita à mão |
| `assets/pixel/` (cena dia e noite, robôs, poses, cabeças) | `src/ui/assets/pixel/`, cópia exata, fora do Prettier | exportado; não se edita à mão |
| `scripts/design-check.mjs` | `scripts/design-check.mjs` e `npm run design:check`, adaptado ao estilo do repo, ao Windows, a `src/ui/texts.ts` e sem testes | `devops-engineer-agent` |
| skill `design-system` | `.claude/skills/design-system/`, com os caminhos do repo | `tech-lead-agent` |
| agente `design-reviewer` | `.claude/agents/design-reviewer-agent.md`, só leitura na trava | `tech-lead-agent` |
| `CLAUDE.design.md` | seção "Interface" do `CLAUDE.md` | `tech-lead-agent` |
| `settings.design.json` (hook PostToolUse) | **não adotado**: o script escreve na saída padrão e sai com 1, o que não chega ao agente e rodaria em toda edição; no lugar, P9 na definição de pronto e `design:check` no CI (DS1) | — |
| `LEIA-ME.md` | consumido; nomes de agentes do pacote (`frontend-engineer`, `test-writer`, `explorador`) mapeados para `web-engineer-agent`, `qa-engineer-agent` e leitura do tech lead | — |

Substituídos e removidos: `docs/design/design-system.html`, `design-plan.md`, `tokens.md`, `robots.md`, `ao-vivo-layout.html` e `references/` (continuam no histórico do git).

### 10.2 Auditoria do código contra o design system
| Área | Situação | Ação |
|---|---|---|
| Tokens | Valores iguais aos do design, nomes diferentes (`--color-*`, `--shadow-glow`, `--sprite-*`); `design:check`: 80 erros em `theme/colors.css`, 18 em `theme/agents.css` | DS1 |
| Foco | `outline: none` em `shell/layout/layout.module.css:75` e `screens/project-gate/project-gate.module.css:2` | DS1 |
| Fontes | Inter, JetBrains Mono e Pixelify Sans já empacotadas (`theme/fonts/`, OFL) | nenhuma |
| Texto fora do módulo | 1 aviso em `src/main.tsx` | DS1 |
| Kit | Existem botão, cartão, diálogo, diff, badge, tabela, abas, ícones e avatar, sem as medidas e os cinco estados de `componentes.md`; faltam botão-ícone, select, chip, tag, skeleton, estado vazio, popover, toast, tooltip, itens de barra lateral, feed e sequência (seletor de cor e campo de instruções ficam com US-25 e US-26, Fase 4) | DS2 |
| Navegação | Abas Ao vivo, Time e Resumo; rotas `historico` e `sessao/:sid` removidas | resolvida em 2026-12-29 (DS3) |
| Identidade do agente | `agent-look.ts` usa FNV-1a, mas 3 antenas × 3 visores em vez de 12 variações por `nome#robo`, sem resolver cor repetida no time e sem escolha do usuário | DS4 |
| Projetos (US-01) | Entregue sobre o design anterior | realinhar na Fase 4 |
| Navegador sem suporte (US-04) | Entregue sobre o design anterior | realinhar na Fase 4 |
| Monitoramento (US-09 a US-11) | Tela única com instalar, atualizar e remover; a prancha tem só os cinco passos de instalação | realinhar a instalação; atualizar e remover ficam como estão (D2) |
| Ao vivo (US-14 a US-17) | `viz/` com lista do time, árvore, sequência e detalhe, com textos próprios ("Em execução", "Término não recebido"); sem barra de filtros, chips, feed, popover, toast e faixas de largura | Fase 5 |
| Cena (US-23, prévia) | Arte própria em `assets/office/` (24 SVGs) e `robot-sprite.ts` com cores literais; mapa 550 de largura, mas geometria diferente (topo das baias em 34, não 46) | Fase 5b |
| Domínio, contrato, coletor, worker, adaptadores | Sem relação com o visual; continuam valendo | nenhuma |
| Modo demonstração (`?demo=1`) | Fonte de dados fictícia, sem tela própria | mantido (D7) |

### 10.3 Decisões do usuário (tomadas em 2026-12-15)
| # | Questão | Decisão |
|---|---|---|
| D1 | A prancha Time edita as instruções e grava em `.claude/agents/<nome>.md`. Hoje o app só escreve em `settings.json` e `agent-vision/` (RNF04, RN-14, ADR-017) | **Aceita.** O app pode escrever em `.claude/agents/<nome>.md`, só pela edição de instruções, com clique e sem sobrescrever mudança feita no disco. Muda RNF04 e RN-14; ADR novo |
| D2 | Já entregues e sem prancha: atualizar coletor (US-10), remover monitoramento (US-11), apelido e remoção de projeto (US-03), nome do orquestrador (US-08) | **Como está, por ora.** O código de US-10 e US-11 fica, sem trabalho novo; apelido e remoção da US-03 e a US-08 não são implementados até nova decisão |
| D3 | Select "Time" na barra de filtros da Ao vivo: um projeto tem um só time | **Botão não clicável** que só mostra o nome do time |
| D4 | Toast "desligável nas preferências" e apresentação sem botão: não há prancha de preferências nem gatilho de entrada | **Toast sempre ligado**, sem preferência. Apresentação por `?apresentacao=1` |
| D5 | Botão "Ver requisitos" na prancha Navegador, sem página de destino | **Remover** o botão |
| D6 | Select "Sessão": só sessões em andamento (RF18) ou também encerradas | **Em andamento e encerradas do dia** |
| D7 | Modo demonstração `?demo=1` | **Manter** |

### 10.4 Documentos revisados depois das decisões
- `requirements.md` 2.11 e `docs/user-stories/`: RF23, RF24, RF26, RF28 e US-18, US-20, US-22 descartados; RF18 com as sessões encerradas do dia; RF27 e US-21 conforme a prancha; RF32 e US-25 (cor do agente) e RF33 e US-26 (instruções) novos; RNF04 e RN-14 com a escrita em `agents/`. RF03, RF09, US-03 e US-08 ficam como estão (D2).
- `architecture.md` 2.20 e ADRs (`architect-agent`): ADR-021, escrita em `agents/` (aceito), telas e rotas, ADR-011 (design system definido, tokens exportados) e ADR-016 (atlas gerado a partir de `src/ui/assets/pixel/`).

