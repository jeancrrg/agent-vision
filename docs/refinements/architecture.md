# agent-vision: arquitetura

> Versão 2.22 · 2026-12-15 · Status: **aprovado**
> 2.22: chamadas em paralelo empilhadas na aba Sequência, uma por linha e cada uma com a tag "em paralelo", como na prancha; substitui o "lado a lado" da 2.17 (§4.5, US-15, decisão do usuário). `parallelGroup` e o domínio não mudam.
> 2.21: ADR-021 aceito (escrita das instruções do agente em `agents/`, §1.3, §4.10, §5.2, §7): *Salvar* ou `Ctrl+S` basta, sem diálogo de diff; CRLF regravado como CRLF. RNF04 e RN-14 ainda precisam de texto novo do usuário.
> 2.20: telas e rotas conforme o design system definitivo (§4.5, §4.6): sem Histórico, detalhe de sessão e Diagnóstico; select Sessão com sessões em andamento e encerradas do dia (D6); tokens em `src/ui/tokens/`; escrita das instruções do agente em `agents/` (§1.3, §4.10, §5.2, §7), como proposta (ADR-021).
> 2.19: §4.9 descreve, como **proposta** (ADR-020, não aceito), o desempenho da tela Ao vivo: relógio compartilhado, janela de renderização, opções e tetos do leitor, campo `oversized` e patches condicionais. Nada de §4.1 a §4.4 muda até a aceitação.
> 2.18: fonte real da tela Ao vivo (§4.1, §4.3, ADR-019, aceito): motor `application/live/`, protocolo em `ports/`, adaptador `live-worker`.
> 2.17: porta `LiveFeed` (§4.1), formatos de `callSequence`, `callTree`, `callerOf` e `teamRoster` e "em paralelo" sem chamada "sem sinal" (§4.2), paralelos lado a lado na sequência (§4.5).
> 2.16: chamada aberta antes de um `session_end` segue "sem sinal" e `agent_start` tardio reabre a chamada (§4.2, RN-05); parâmetro `limits` de `projectSession` (§4.2) e módulo `domain/event-lines.ts` (§4.1).
> 2.15: decisões da Fase 5: modelo e reconstrução da sessão (§4.2), ciclo de leitura (§4.3, ADR-005), estado derivado (§4.4) e tela Ao vivo (§4.5).
> 2.14: `FolderMissingError` em `hasAccess` e `requestAccess` quando a pasta foi movida (§4.7, §6, US-02).
> 2.13: reabrir projeto, reautorizar, pasta não encontrada e remover da lista (§4.7, US-02).
> 2.12: recusa da `.claude` global (§4.7, ADR-017) e arquivo que não é UTF-8 (§4.8, §5, §6).
> 2.11: §4.7 descreve a reautorização de pasta salva sem acesso (`access_required`).
> 2.10: porta `FolderPicker`, catálogo de projetos e fluxo de adição (§4.7).
> Decisões detalhadas em [`adr/`](../adr/). Requisitos em [`requirements.md`](requirements.md). Plano em [`implementation-plan.md`](implementation-plan.md).

## 1. Visão geral

Dois artefatos, sem servidor de aplicação:

1. **Coletor**: script Node.js sem dependências, instalado pelo app dentro do projeto. O Claude Code o executa a cada hook e ele grava eventos em JSONL.
2. **App web**: site estático (SPA) que lê somente a pasta `.claude` do projeto (ADR-017) pela File System Access API, reconstrói as sessões a partir dos eventos e mostra time, ao vivo (escritório virtual, árvore e sequência de chamadas) e histórico.

O único canal entre os dois é a pasta `.claude` do projeto.

### 1.1 Contexto (C4 nível 1)
```mermaid
flowchart LR
  dev([Dev orquestrador])
  cc[Claude Code]
  fs[(Pasta .claude do projeto)]
  app[agent-vision<br/>app web]
  host[Hospedagem estática]

  dev -- usa --> cc
  dev -- abre no Chrome/Edge --> app
  host -- entrega HTML/JS/CSS uma vez --> app
  cc -- executa hooks --> col[Coletor]
  col -- grava eventos --> fs
  app -- lê agentes e eventos<br/>grava settings e coletor --> fs
```

### 1.2 Contêineres (C4 nível 2)
| Contêiner | Tecnologia | Responsabilidade |
|---|---|---|
| Coletor | Node.js 18+, ESM, arquivo único, zero dependências | Normalizar o payload do hook, filtrar campos, calcular tokens, acrescentar o evento ao JSONL |
| App web: thread principal | React 19, TypeScript, Zustand | Interface, navegação, assistente de instalação |
| App web: worker de leitura | Web Worker, TypeScript | Leitura incremental, parsing, projeção de sessões e métricas |
| Armazenamento do navegador | IndexedDB | Handles das pastas, preferências (ex.: nome do orquestrador), cache de projeções |
| Pasta `.claude` do projeto | Sistema de arquivos | Agentes, `settings.json`, eventos (fonte de verdade do histórico) |

### 1.3 Arquivos no projeto do usuário
O app só tem acesso à pasta `.claude` (ADR-017).
```
<projeto>/.claude/                       # raiz do acesso do app
├── agents/*.md                          # time (do usuário; leitura, e escrita só das instruções do agente aberto, ADR-021 aceito)
├── settings.json                        # app acrescenta hooks (com confirmação)
└── agent-vision/
    ├── .gitignore                       # ignora os arquivos locais abaixo
    ├── collector.mjs                    # coletor (versionado no git, opcional)
    ├── settings.json.agent-vision.bak   # local
    ├── collector-errors.log             # local
    └── events/                          # local
        └── <session_id>.jsonl
```

## 2. Coletor

### 2.1 Hooks registrados
| Hook do Claude Code | Evento gravado | Observação |
|---|---|---|
| `SessionStart` | `session_start` | Origem: novo, retomado, limpo |
| `UserPromptSubmit` | `request` | Texto descartado; só a marca `auto` |
| `PreToolUse` (matcher `Agent`) | `agent_call` | `tool_use_id`, `subagent_type`, `description` (até 200 caracteres) e chamador (`agent_id` de quem chama; ausente = orquestrador) |
| `PostToolUse` (matcher `Agent`) | `agent_link` | Liga `tool_use_id` ao `agent_id` do chamado ([relatório](phase-0-spike-report.md)) |
| `SubagentStart` | `agent_start` | `agent_id`, `agent_type`; não traz o chamador |
| `SubagentStop` | `agent_stop` | Tokens do transcript do agente |
| `Stop` | `turn_stop` | Tokens do orquestrador até o momento |
| `SessionEnd` | `session_end` | Motivo do fim |

Comando registrado, sem shell (Fase 0, P-06): `"command": "node", "args": ["${CLAUDE_PROJECT_DIR}/.claude/agent-vision/collector.mjs", "<Hook>"]`, com `timeout: 5`. Validado no Windows; Linux pendente.

### 2.2 Pipeline interno
```
stdin (JSON do hook)
  → parse (falha: registra erro, sai 0)
  → normalizar para o contrato v1 (adaptador "claude-code")
  → filtrar pela lista de campos permitidos (RN-07)
  → [agent_stop | turn_stop] calcular tokens lendo o transcript em streaming, com limite de 3 s
  → serializar uma linha JSON (< 4 KB)
  → appendFile em events/<session>.jsonl (uma única escrita)
  → exit 0, sem saída padrão
```
- Escrita única por linha, em modo append, para reduzir intercalação entre subagentes paralelos. O leitor tolera intercalação mesmo assim (RNF12).
- Se o cálculo de tokens passar do limite, grava `tokens: null` e `tokensPending: true`; o app mostra "tokens indisponíveis".
- O coletor é escrito em TypeScript no repositório e empacotado com esbuild em um único `collector.mjs`. O app web embute esse arquivo no build e o grava no projeto na instalação.

## 3. Contrato de eventos v1

Uma linha por evento, UTF-8, JSON compacto.

```json
{"v":1,"id":"01JF3K8Z6Q4W2N7M5T9R1B3C8D","time":"2026-12-10T14:03:22.118Z","source":"claude-code","collector":"1.0.0",
 "session":"4ba0c1","event":"agent_stop","agentId":"a1fe","agentType":"backend","model":"sonnet",
 "tokens":{"input":1200,"output":3400,"cacheRead":68000,"cacheWrite":900}}
```

| Campo | Tipo | Obrig. | Descrição |
|---|---|---|---|
| `v` | inteiro | sim | Versão maior do contrato |
| `id` | string | sim | ULID gerado pelo coletor; chave de deduplicação |
| `time` | ISO 8601 UTC | sim | Momento do hook |
| `source` | string | sim | Ferramenta de origem (`claude-code`) |
| `collector` | semver | sim | Versão do coletor |
| `session` | string | sim | Id da sessão |
| `event` | enum | sim | `session_start`, `request`, `agent_call`, `agent_link`, `agent_start`, `agent_stop`, `turn_stop`, `session_end` |
| `agentId` | string | agent_link, agent_start, agent_stop | Id da chamada |
| `agentType` | string | agent_call, agent_link, agent_start | Nome do agente. Opcional só no `agent_stop`: sem ele o evento é gravado, e o app o descarta por não ter início correspondente (RN-04) |
| `toolUseId` | string | agent_call, agent_link | Id da chamada de ferramenta |
| `promptId` | string | não | Id do pedido que originou o evento |
| `callerId` | string\|null | agent_call | `null` = orquestrador |
| `description` | string | agent_call | Até 200 caracteres |
| `model` | string | não | Modelo informado |
| `tokens` | objeto\|null | agent_stop, turn_stop | `input`, `output`, `cacheRead`, `cacheWrite` |
| `tokensPending` | boolean | não | Só em `agent_stop` e `turn_stop`: `true`, com `tokens: null`, quando o cálculo não foi concluído (tempo de 3 s esgotado ou transcript ausente, recusado ou ilegível) |
| `auto` | boolean | request | Pedido gerado pelo sistema |
| `reason` | string | session_* | Origem ou motivo do fim |

O schema fica em `src/contract` (TypeScript + Zod para o app; JSON Schema gerado para documentação). O coletor monta cada evento campo a campo, a partir de uma lista de permitidos, sem dependências; os testes validam a saída contra o schema. A regra "`tokensPending` verdadeiro exige `tokens` null" é verificada pelo schema do código e não aparece no JSON Schema gerado.

**Correlação `agent_call` → `agent_start`:** ao vivo, a primeira chamada pendente do mesmo `agentType` (fila FIFO) fornece descrição e chamador. Quando chega o `agent_link`, o par `toolUseId` + `agentId` substitui a suposição. Em primeiro plano ele só chega no fim da chamada.

## 4. App web

### 4.1 Camadas (arquitetura hexagonal)
```
src/
├── domain/            # puro: entidades, projeção de sessões, métricas. Sem React, sem DOM, sem I/O
├── application/       # casos de uso; dependem só de domain/ e das portas
│   ├── install/       # instalar, atualizar e remover o monitoramento (mesclagem de settings.json)
│   └── live/          # motor de leitura incremental (`createLiveReader`) e nomes do time; sem timer (ADR-019)
├── ports/             # interfaces: ProjectFolder (inclui createDirectory), FolderPicker, EventSource, LiveFeed, Storage, Clock
├── adapters/
│   ├── fs-access/     # File System Access API (produção)
│   ├── fs-memory/     # pasta em memória (testes e demonstração)
│   ├── claude-code/   # leitura de agentes .md e mapeamento de eventos da fonte
│   ├── live-worker/   # `LiveFeed` na thread principal: cria o worker e fala o protocolo (ADR-019)
│   └── indexeddb/     # handles, preferências, cache
├── worker/            # entrada do Web Worker e ciclo de leitura (2 s / 10 s); o protocolo fica em ports/live-worker-protocol.ts
├── ui/
│   ├── kit/           # componentes base do design system
│   ├── theme/         # tokens de design em CSS: cores, tipografia e base, temas claro e escuro
│   ├── texts.ts       # textos pt-BR centralizados
│   ├── viz/           # SVG: árvore, sequência e linha do tempo
│   ├── scene/         # escritório em Canvas 2D (ADR-016)
│   └── screens/       # telas por rota
└── main.tsx           # composição: liga adaptadores às portas
```
Em `domain/`, os tipos da sessão ficam em `session.ts` e a reconstrução em `project-session.ts` (nome exigido pelo limite de cobertura de RNF24).

`domain/event-lines.ts` transforma os bytes lidos de um arquivo de eventos em eventos válidos: `readEventLines(bytes) → { events, rest, invalidLines, newerVersionLines }`. Só linhas terminadas em `\n` são processadas; `rest` são os bytes depois do último `\n`, que quem lê junta à leitura seguinte (§4.3). Linha em branco é ignorada. `newerVersionLines` conta as linhas com `v` maior que a versão do contrato conhecida pelo app (RN-11); `invalidLines`, as demais rejeitadas (UTF-8 inválido, JSON inválido ou fora do schema). Linha rejeitada não interrompe as outras (RNF12).

Regra de dependência: `ui → application → domain`; `adapters` implementam `ports`; nada importa `ui` ou `adapters` de dentro de `domain`. Verificada por regra de lint (`eslint-plugin-boundaries`).

A porta `LiveFeed` entrega à interface o time e as sessões já projetadas:
```ts
interface LiveSnapshot {
	team: readonly string[];
	sessions: readonly Session[];
}

type LiveUpdate = { status: 'ready'; snapshot: LiveSnapshot } | { status: 'error' };

interface LiveFeed {
	subscribe(listener: (update: LiveUpdate) => void): () => void;
}
```
- `subscribe` devolve a função que cancela a assinatura. Cada atualização `ready` traz o snapshot completo; quem filtra as sessões em andamento é a interface. "Tentar de novo", após `error`, é assinar outra vez.
- `application/live-feed.ts` reexporta os tipos para a interface, e `OpenedProject.live` (opcional) leva a porta até a tela; sem ele, a tela Ao vivo mostra indisponível.
- Único adaptador até aqui: demonstração (`adapters/fs-memory/demo-live-feed.ts`), com eventos sintéticos projetados por `projectSession`, que emite ao assinar e a cada 2 s. A leitura de projeto real (§4.3) ainda não existe.

### 4.2 Modelo de domínio
```mermaid
classDiagram
  Project "1" --> "*" Agent
  Project "1" --> "*" Session
  Session "1" --> "*" Request
  Session "1" --> "*" AgentCall
  AgentCall "0..1" --> "*" AgentCall : chamou

  class Agent { name; description; model; tools[]; instructions; file; valid; error? }
  class Session { id; startedAt; lastEventAt; endedAt?; status: active|inactive|ended; requests[]; calls[]; orchestratorTokens?; tokensTotal }
  class AgentCall { id; agentType; callerId?; requestId?; description?; startedAt; endedAt?; status: running|done|no_signal; tokens? }
  class Request { id; time; auto }
```

Funções puras centrais (testes conforme ADR-012, com a cobertura de RNF24):
- `projectSession(events, now) → Session | null`: reconstrói a sessão aplicando RN-01 a RN-05; `null` sem eventos.
- `callSequence(session) → SequenceItem[]`: chamadas em ordem de início, agrupadas por pedido (RF20).
- `callTree(session) → CallTree`: árvore de quem chamou quem, a partir do orquestrador (RF19).
- `callerOf(session, call) → Caller`: quem fez a chamada.
- `teamRoster(session, team) → Roster`: situação de cada agente na sessão.
- `summarize(sessions[], agents, period) → TeamSummary`: uso e tokens por agente, agentes nunca chamados (RF25).

#### `projectSession`
```ts
function projectSession(
	events: readonly AgentVisionEvent[],
	now: Date,
	limits?: SessionLimits,
): Session | null;
```
`limits` é opcional: `{ noSignalMs, inactiveMs }`, por padrão 15 minutos (RN-05, limite configurável) e 30 minutos (RN-02).

Recebe os eventos de uma sessão, já validados pelo contrato (linha inválida e versão desconhecida são tratadas antes, por `readEventLines`, §4.1). Não muta a entrada. Horários em `Session` são as cadeias ISO 8601 dos eventos, serializáveis entre o worker e a interface; durações não são guardadas.

Preparação: descarta `id` repetido e ordena por `time`, desempatando por `id` (RNF12).

Chamadas:
- `AgentCall.id` é o `agentId`. Só há chamada com `agent_start` (RN-04); `agent_stop`, `agent_link` ou `agent_call` sem início não criam chamada.
- `agentId` repetido: o início é o do primeiro `agent_start`; término e tokens, os do último `agent_stop`.
- Reabertura: um `agent_start` posterior ao último `agent_stop` reabre a chamada, que mantém o primeiro início e fica sem `endedAt` e sem `tokens` até novo término. "Posterior" segue a ordem da preparação.
- Dados do `agent_call` (`description`, `callerId`, `requestId`): pelo par do `agent_link` (`toolUseId` e `agentId`), aplicado antes da fila; sem ele, a `agent_call` pendente mais antiga do mesmo `agentType`, anterior ao início (§3). Vale o primeiro `agent_link` de cada `agentId`, e `agent_call` ligada a um `agentId` sai da fila.
- `callerId`: `null` é o orquestrador; ausente quando nenhuma `agent_call` corresponde (chamador desconhecido).
- `requestId`: `promptId` da `agent_call`; na falta, o do `agent_start`.
- `tokens`: ausente enquanto não há término; `null` é "tokens indisponíveis".

Pedidos: um por `request`, com `id` igual ao `promptId` (na falta, o `id` do evento) e a marca `auto` (RN-03).

Estados, com `silêncio = now − lastEventAt` (horário do último evento da sessão):

| Alvo | Estado | Condição, nesta ordem |
|---|---|---|
| Sessão | `ended` | há `session_end` sem `session_start` posterior |
| Sessão | `inactive` | silêncio de `inactiveMs` ou mais (RN-02) |
| Sessão | `active` | demais casos |
| Chamada | `done` | fechada: tem `agent_stop` sem `agent_start` posterior, mesmo que o término chegue depois de "sem sinal" ou do `session_end` |
| Chamada | `no_signal` | aberta e: há `session_end` posterior ao último `agent_start`, na hora, e continua assim se a sessão reabrir; ou sessão `ended` ou `inactive`; ou silêncio de `noSignalMs` ou mais (RN-05) |
| Chamada | `running` | demais casos |

Tokens da sessão: `orchestratorTokens` vem do último `turn_stop` com `tokens` preenchido (o valor é acumulado); `tokensTotal` soma, por categoria (RN-08), esse valor e os tokens conhecidos das chamadas.

#### Visões da sessão
```ts
interface SequenceItem {
	requestId?: string;
	kind: 'user' | 'auto' | 'unknown';
	number?: number;
	time: string;
	calls: SequenceCall[];
}

interface SequenceCall {
	call: AgentCall;
	position: number;
	occurrence: number;
	parallelGroup?: number;
}

interface CallTree {
	orchestrated: TreeNode[];
	unlinked: TreeNode[];
}

interface TreeNode {
	call: AgentCall;
	children: TreeNode[];
}

type Caller =
	{ kind: 'orchestrator' } | { kind: 'agent'; agentType: string } | { kind: 'unknown' };

interface Roster {
	agents: RosterEntry[];
	waitingFor: number;
}

interface RosterEntry {
	agentType: string;
	state: CallStatus | 'never_called';
	lost: boolean;
	call?: AgentCall;
}
```
`callSequence`:
- Há um item por pedido da sessão, mesmo sem chamadas; `number` conta só os pedidos `user`. Chamada cujo `requestId` não corresponde a um pedido vai para um item `unknown`, um por `requestId` (as sem `requestId` ficam juntas), com o horário da primeira. Itens em ordem de `time`.
- `position` é a ordem de início da chamada na sessão; `occurrence`, a ordem entre as do mesmo `agentType`.
- "Em paralelo": mesmo chamador, mesmo pedido e intervalos sobrepostos (chamada sem término segue aberta). Fica de fora a chamada "sem sinal" (decisão aprovada pelo usuário) e a de chamador ou pedido desconhecido. A sobreposição encadeia: o grupo reúne as chamadas que se sobrepõem em sequência. `parallelGroup` numera os grupos de duas ou mais; nas demais fica ausente.

`callTree`: `orchestrated` são as chamadas com `callerId` `null`; `unlinked`, as de chamador desconhecido ou não encontrado entre as iniciadas antes. As chamadas feitas por qualquer uma delas ficam em `children`. Irmãos em ordem de início.

`teamRoster`: `agents` reúne o time e, depois, os agentes chamados que não estão nele. `call` é a chamada `running` mais recente ou, sem nenhuma, a última iniciada, e dá o `state`; sem chamada, `never_called`. `lost` indica que alguma chamada do agente está "sem sinal". `waitingFor` conta as chamadas `running` feitas pelo orquestrador.

### 4.3 Leitura e atualização
```mermaid
sequenceDiagram
  participant UI as UI (thread principal)
  participant W as Worker
  participant FS as Pasta .claude
  participant DB as IndexedDB
  UI->>W: abrir(projeto, handle)
  W->>DB: cache de projeções (por arquivo: tamanho + offset)
  W->>FS: listar events/*.jsonl, agents/*.md
  W->>FS: ler só os bytes após o offset salvo
  W->>W: parse, dedup por id, projetar sessões
  W-->>UI: snapshot (time, sessões)
  loop a cada 2 s com aba visível
    W->>FS: listar events/
    W->>FS: getFile() dos arquivos novos e ativos (inativos: a cada 10 s)
    W->>FS: lê bytes novos (se houver)
    W->>W: reprojeta com o horário atual
    W-->>UI: patch das sessões afetadas
  end
  W->>DB: salva offsets e projeções (com debounce)
```
- O handle da pasta é transferido ao worker (é serializável).
- Uma linha sem `\n` final fica guardada até a próxima leitura.
- Agentes são relidos quando `lastModified` muda.
- O cache invalida sozinho se o arquivo encolher (apagado ou truncado).
- Arquivo ativo é o de sessão `active`; os demais são inativos (ADR-005).
- "Sem sinal" e "inativa" dependem só do tempo: o ciclo reavalia o estado mesmo sem bytes novos, e o cache não congela estados.
- Fonte real da tela Ao vivo (ADR-019, aceito): o motor `createLiveReader` roda no worker, que recebe o handle em `open` e encadeia `poll` a cada 2 s (inativos a cada 10 s), pausado com a aba oculta. Entrega snapshots completos, só quando mudam. Arquivo nunca visto com `lastModified` anterior a `now - limits.inactiveMs` (30 min por padrão, RN-02) não é lido, mesmo em `full`, até mudar. O cache IndexedDB deste diagrama fica para a Fase 6.

### 4.4 Estado na interface
- **Zustand** com um store por área: `projects`, `team`, `sessions`, `ui`. Cada store é criado quando houver estado compartilhado entre componentes.
- O worker é a fonte de verdade dos dados derivados; o store só recebe snapshots e patches.
- Seleções e filtros vão na URL (hash), para permitir voltar e compartilhar a tela no modo apresentação.
- A duração em curso é calculada na interface, a partir de `startedAt` e do relógio; não entra no snapshot nem no store.

### 4.5 Telas
Só existe tela com prancha em `docs/design/reference/` (`.claude/rules/design-system.md`).
| Rota | Tela (prancha) | RFs |
|---|---|---|
| `#/` | Projetos (`Projetos`): lista, adicionar, reautorizar | RF01–RF04 |
| `#/p/:id/time` | Time (`Time`): lista, cor do agente, instruções (leitura, edição, sem permissão, conflito) | RF05–RF08, RF32, RF33 |
| `#/p/:id/ao-vivo` | Ao vivo (`Main`, `AoVivoEscuro`): escritório, árvore e sequência de chamadas, select Sessão | RF18–RF22, RF29–RF31 |
| `#/p/:id/resumo` | Resumo do time (`Resumo`) | RF25 |
| `#/p/:id/monitoramento` | Instalação (`Instalacao`): instalar, atualizar, remover | RF10–RF13 |
| `?apresentacao=1` | Apresentação (`Apresentacao`), 1920×1080, em qualquer rota | RF27 |
| (sem rota) | Navegador sem suporte (`Navegador`), no lugar do app | RF28 |
| (em cada tela) | Estados vazios e de erro (`Estados`): sem projeto, sem sessão ativa, permissão expirada, erro de leitura, instruções mudaram no disco, carregando | RF02 |

Fora do MVP, sem rota: Histórico, detalhe de sessão e Diagnóstico (RF23, RF24, RF26 e o diagnóstico de RF28 descartados). O nome de exibição do orquestrador (RF09) e o apelido e a remoção da US-03 ficam suspensos (D2); não há tela para eles.

O select **Sessão** da tela Ao vivo lista as sessões em andamento e as encerradas do dia (D6, RF18). O dia é o local do navegador, calculado na interface a partir de `endedAt`; `projectSession` e o contrato não mudam. A sessão escolhida vai no hash, como o resto da seleção (§4.4).

Ao vivo na Fase 5: árvore e sequência ocupam o centro da tela até a cena entrar, na Fase 5b (ADR-016). A lista lateral do time entra; o feed "Atividade" não.

Na sequência, a ordem de início prevalece: as chamadas ficam empilhadas na lista, uma por linha, e cada chamada com `parallelGroup` leva a tag "em paralelo", sejam ou não consecutivas as do mesmo grupo. Não há grade lado a lado nem contêiner de grupo (pranchas `Main` e `AoVivoEscuro`; decisão do usuário).

### 4.6 Interface visual
Design system próprio (ADR-011): a fonte visual é `docs/design/` (pranchas em `reference/`, regras em `telas/`, `componentes.md`, `cena.md`, `robos.md`). Os tokens são exportados e ficam em `src/ui/tokens/` (`tokens.css`, `tokens.ts`, `agents.ts`), e a arte em `src/ui/assets/pixel/`; nenhum dos dois se edita à mão. Tokens CSS (cor, espaço, tipografia, raio), tema claro e escuro, componentes base em `ui/kit/`. Linha do tempo e árvore de chamadas desenhadas em SVG próprio. Fontes do sistema ou empacotadas no build, sem carregamento externo. A cena do escritório usa Canvas 2D (ADR-016); o conceito visual está em [`cena.md`](../design/cena.md).

### 4.7 Projetos
A porta `FolderPicker` isola o seletor e a permissão; nenhum tipo do navegador sai de `adapters/`:
```ts
class FolderMissingError extends Error {}

interface FolderPicker {
	pick(): Promise<FolderGrant | null>;
	restore(handle: unknown): FolderGrant | null;
}

interface FolderGrant {
	readonly name: string;
	readonly handle: unknown;
	isSameFolder(other: FolderGrant): Promise<boolean>;
	hasAccess(): Promise<boolean>;
	requestAccess(): Promise<boolean>;
	isAvailable(): Promise<boolean>;
	open(): ProjectFolder;
}
```
`handle` é opaco: serve só para persistir (e, depois, transferir ao worker). `hasAccess` e `requestAccess` referem-se a leitura e escrita: devolvem `false` se o acesso é negado e podem rejeitar com `FolderMissingError` se a pasta foi movida ou apagada (no `fs-access`, `NotFoundError` ou `TypeMismatchError`). `application/project-catalog.ts` reexporta o erro para a interface.

Adicionar (RF01, ADR-017), nesta ordem:
1. `pick` abre o seletor só com leitura; cancelamento ou recusa devolve `null`.
2. Nome diferente de `.claude`: recusa (`wrong_folder`), sem chamar `open` nem outro método.
   - Pasta global (ADR-017): `open` e, na raiz, só `exists` de `.credentials.json`, `history.jsonl` e `projects`. Havendo qualquer um, recusa (`global_folder`), antes de consultar os projetos salvos, de `requestAccess` e de gravar. Nenhuma outra operação é feita na pasta. Erro em `exists` não aceita a pasta.
3. Pasta já salva (`isSameFolder`, sobre `isSameEntry`):
   - com acesso (`hasAccess`): devolve `existing` e abre o projeto salvo;
   - sem acesso, ou com o handle salvo rejeitando com `FolderMissingError`: devolve `access_required` com `id`, `name` e `confirm`. A tela pede um clique de confirmação ("Liberar acesso"); `confirm` chama `requestAccess` como primeira operação assíncrona. Concedida: o handle recém-escolhido substitui o handle salvo daquele projeto, e os demais registros não mudam. Negada ou cancelada: nada muda.
4. Pasta nova: o usuário informa o nome; no clique de confirmação, `requestAccess` pede a escrita, como primeira operação assíncrona. Negada ou cancelada: nada é salvo.
5. Pasta nova: grava o registro `{ id, name, handle }`.

`application/project-catalog.ts` é o único acesso da interface aos projetos. Os registros ficam na chave `projects` da porta `Storage`, implementada em `adapters/indexeddb/`. O modo demonstração não usa catálogo, seletor nem IndexedDB. A validação de caminho relativo (RNF31) fica em `domain/` e é usada por `fs-access` e `fs-memory`.

Nas recusas (`wrong_folder` e `global_folder`), o navegador já concedeu a leitura da pasta antes da conferência; o app não lê o conteúdo nem guarda o handle. `ProjectFolder.exists(path)` responde se há uma entrada, arquivo ou pasta, naquele caminho, sem abrir o arquivo nem listar a pasta.

Reabrir (RF02, US-02):
```ts
type OpenResult =
	| { status: 'ready'; project: OpenedProject }
	| { status: 'access_required'; reauthorization: ProjectReauthorization }
	| { status: 'folder_missing'; name: string }
	| { status: 'not_found' };

type RelinkResult =
	| { status: 'selected'; reauthorization: ProjectReauthorization }
	| { status: 'wrong_folder'; folderName: string }
	| { status: 'global_folder' }
	| { status: 'other_project'; name: string }
	| { status: 'cancelled' };

interface ProjectCatalog {
	list(): Promise<ProjectEntry[]>;
	pick(): Promise<PickResult>;
	open(id: string): Promise<OpenResult>;
	relink(id: string): Promise<RelinkResult>;
	remove(id: string): Promise<void>;
	lastOpened(): Promise<string | null>;
	markOpened(id: string): Promise<void>;
}
```
- `open` confere, nesta ordem: registro (`not_found`), `hasAccess` (`access_required`) e `isAvailable` (`folder_missing`). `open` não muda o último projeto, porque os cartões da lista também o chamam.
- `FolderMissingError` em `hasAccess` faz `open` devolver `folder_missing`. Se for `requestAccess` que rejeita, no clique em "Reautorizar", o catálogo guarda o id em memória (não persiste), `confirm` repassa o erro e a tela reabre o projeto: `open` devolve `folder_missing`, mesmo que `hasAccess` responda `false`, e a tela mostra pasta não encontrada. Um `confirm` concedido esquece o id.
- `reauthorization.confirm` chama `requestAccess` como primeira operação assíncrona do clique; o handle já foi restaurado por `open`.
- `isAvailable` avança uma única entrada na raiz da `.claude` e descarta o resultado, sem guardar nomes. `NotFoundError` ou `TypeMismatchError` significa pasta movida ou apagada; uma `.claude` vazia ou sem `agents/` continua disponível.
- `relink` chama `pick` como primeira operação assíncrona do clique e aplica as mesmas recusas da adição. Pasta de outro projeto salvo devolve `other_project`. Em `selected`, `confirm` pede a escrita e substitui o handle daquele registro, mantendo `id` e nome. O navegador não permite provar que é o mesmo repositório; vale a escolha do usuário.
- `remove` apaga o registro e, se for o caso, o último projeto, sem acessar a pasta. A tela confirma antes e avisa que nenhum arquivo é apagado.
- `markOpened` grava a chave `lastProject` na porta `Storage`, só para id salvo. Quem chama é a porta de entrada das rotas `/p/:id` (§4.5). `lastOpened` devolve `null` se o id não está mais na lista.
- O redirecionamento acontece uma vez por carga do app, em `main.tsx`, antes de montar o roteador, e só quando o endereço é a raiz (`''`, `#` ou `#/`): `history.replaceState` para o último projeto. Voltar à lista dentro do app não redireciona. Falha na leitura abre a lista.

As rotas `/p/:id` passam por um componente comum (`ui/screens/project-gate/`), que abre o projeto, mostra carregando, "Acesso expirado" com "Reautorizar", pasta não encontrada com "Escolher a pasta de novo" e "Remover projeto", ou projeto inexistente, e só então monta a tela, entregando o `OpenedProject` pelo contexto do roteador. O cartão da lista mostra o mesmo estado em texto, sem botões próprios.

### 4.8 Leitura de texto
Regravar um arquivo lido com substituição de bytes inválidos o corrompe. Por isso, em `ProjectFolder`:
- `readText` devolve `null` se o arquivo não existe e lança `InvalidEncodingError` se os bytes não são UTF-8 válido.
- Um BOM inicial é mantido no texto, como `U+FEFF`; `writeText` grava o texto como recebeu, sem acrescentar nem retirar BOM. Ler e regravar preserva os bytes.
- Quem interpreta o texto ignora o BOM inicial.

O erro e a decodificação ficam em `domain/`, usados por `fs-access` e `fs-memory` e reconhecidos por `application/`:
```ts
export class InvalidEncodingError extends Error {
	readonly path: string;
}

export function decodeUtf8(bytes: Uint8Array, path: string): string;
```
A interface não vê o erro: `application/` o converte em estado.

### 4.9 Desempenho da tela Ao vivo (proposta, ADR-020)
Motivo: a medição da fonte real cumpre o RNF07 e falha o RNF10 a partir de 500 chamadas numa sessão. Esta seção só vale depois que o usuário aceitar o ADR-020; até lá, §4.1 a §4.4 descrevem o que existe.

Ordem das fatias, com a medição antes e depois de cada uma:
| Fatia | Alvo | Contrato |
|---|---|---|
| F6.0 | Perfil de CPU e heap do worker no script do QA | nenhum |
| F6.1 | Relógio compartilhado só nas chamadas sem `endedAt`; `useMemo` das visões; `memo` dos itens; árvore sem custo quadrático | nenhum |
| F6.2 | `createLiveReader(folder, limits, { onlyActive })`; impressão digital por sessão no `live-loop`; `callChanges` sem `JSON.stringify` | nenhum (padrão `onlyActive: false`) |
| F6.3 | `domain/call-window.ts`: `windowSession(session, { limit, keepIds }) → { session, hidden }` e aviso na tela | nenhum |
| F6.4 | Tetos do leitor e `LiveSnapshot.oversized?: readonly string[]` | campo opcional na porta |
| F6.5 | Patches por chamada, condicionados a nova medição | `LiveWorkerResponse` ganha `patch`; `LiveWorkerRequest` ganha `resync` |

- `LiveFeed`, `LiveUpdate` e `subscribe` não mudam; o adaptador `live-worker` continua entregando `LiveSnapshot` à interface, e o `demo-live-feed` segue válido.
- Tetos provisórios do leitor (`application/live/`): 8 MiB por ciclo para arquivos nunca vistos, em ordem de `lastModified` decrescente (o primeiro novo é lido inteiro; leitura incremental nunca é limitada); 64 MiB de bytes retidos em sessões ativas; acima disso o arquivo entra em `oversized`. Sem chunking e sem mudança em `ProjectFolder`.
- Janela: só árvore e sequência a usam; contadores, tokens, lista do time e, na Fase 5b, a cena leem a sessão completa.
- Quando aceito, §4.4 troca "a duração em curso é calculada na interface" por "calculada por um relógio compartilhado, assinado só pelas chamadas sem término".

### 4.10 Instruções do agente (ADR-021, aceito)
A tela Time lê e grava o `.md` do agente aberto por uma porta própria, `AgentInstructionsStore` (`ports/agent-instructions.ts`), com `read(fileName)` e `save(fileName, text, base)`; `base` é a versão (`lastModified`, `size`) lida antes da edição. Resultados de `save`: `saved`, `conflict` (arquivo mudou no disco: não grava; estado "Instruções mudaram no disco"), `no_permission` (estado "Sem permissão de escrita" com *Reautorizar*, §4.7), `not_found`, `invalid_name` e `invalid_encoding`.
- Implementação única em `adapters/claude-code/`, sobre `ProjectFolder`; `application/agents/` é o único chamador de `save`. `application/` e `ports/` não citam a File System Access API (ADR-006).
- Nome validado em `domain/` (RNF31): só nome-base terminado em `.md`, sem separador, `..` nem caminho absoluto; o caminho `agents/<nome>` é montado pelo adaptador.
- Grava só o texto digitado, por *Salvar* ou `Ctrl+S`, sem diálogo de diff (ADR-021, decisão 1); nunca conteúdo de sessão (RN-07). Quebra de linha original preservada: CRLF regravado como CRLF (ADR-021, decisão 2).
- A cor do agente não é gravada no arquivo; fica no app, por projeto.

## 5. Instalação do monitoramento
```mermaid
sequenceDiagram
  participant U as Usuário
  participant A as App
  participant FS as Pasta
  U->>A: Instalar monitoramento
  A->>FS: ler settings.json (pode não existir)
  A->>A: calcular mesclagem (só acrescenta, RN-09)
  A-->>U: prévia: diff do settings.json, arquivos novos
  U->>A: confirmar
  A->>FS: reler settings.json; se mudou, cancela e refaz a prévia
  A->>FS: grava agent-vision/ (backup, collector.mjs, events/, .gitignore) e, por último, settings.json
  A-->>U: instalado; próxima sessão do Claude Code já é registrada
```
Atualizar (RF12) e desinstalar (RF13) seguem o mesmo caminho, com prévia e confirmação. Na remoção o `settings.json` é gravado primeiro, para nenhum hook apontar para um coletor apagado.

### 5.1 Casos de uso
`application/install/` expõe uma fábrica que recebe a pasta e o conteúdo do coletor:
```ts
createMonitoringInstaller(folder: ProjectFolder, collector: string): MonitoringInstaller

interface MonitoringInstaller {
	describe(): Promise<MonitoringState>;
	planInstall(): Promise<PlanResult>;
	planRemoval(options: { deleteHistory: boolean }): Promise<PlanResult>;
	apply(plan: ChangePlan, options: { gitignoreLines: string[] }): Promise<ApplyResult>;
}
```
`planInstall` serve para instalar e atualizar. `apply` relê o `settings.json` e devolve `settings_changed`, com nova prévia, se ele difere do lido na prévia (RNF14).

Arquivo que não é UTF-8 (§4.8):
- `settings.json`: `describe` devolve o problema `{ kind: 'invalid_encoding' }`; `planInstall` e `planRemoval` devolvem `{ status: 'invalid_encoding' }`; nada é gravado. Se deixar de ser UTF-8 depois da prévia, `apply` o trata como mudado: não o grava e devolve `settings_changed` com esse resultado.
- `agent-vision/.gitignore`: fica como está; o plano não o inclui nem sugere linhas. Não bloqueia.
- `agent-vision/collector.mjs`: é arquivo do app; conta como coletor sem versão legível e é regravado.

O BOM do `settings.json` permanece no arquivo editado e no backup. Arquivo só com BOM conta como vazio, e o conteúdo novo mantém o BOM.

### 5.2 Escrita
- Só um serviço (`application/install/`) chama os métodos de escrita da porta (RNF04), com lista exata:
  - gravar: `settings.json`, `agent-vision/collector.mjs`, `agent-vision/.gitignore`, `agent-vision/settings.json.agent-vision.bak`;
  - criar pasta: `agent-vision/events`;
  - remover: `agent-vision/collector.mjs`, `agent-vision/events`, `agent-vision/collector-errors.log` e `agent-vision` somente se vazia.
- O `settings.json` é editado como texto: entradas próprias inseridas no início de cada objeto ou lista e removidas pelo seu trecho, sem reformatar o restante (RN-09). O leitor de JSON com posições e o diff de linhas são próprios, sem dependência.
- Entrada própria: `command` ou `args` contém `.claude/agent-vision/collector.mjs` (RN-09). Uma entrada própria fora do formato registrado é substituída ao instalar, e a prévia mostra a linha removida.

- ADR-021 (aceito): um segundo serviço, `application/agents/`, grava somente `agents/<nome>.md` do agente aberto, por ação explícita (§4.10). Cada serviço tem a sua lista exata; o instalador não grava em `agents/`.

### 5.3 Coletor no app e versão
- `main.tsx` importa `generated/collector.mjs?raw` e entrega o texto ao instalador. É só uma cadeia no bundle: sem requisição e sem mudança na CSP. `build:collector` precede `dev` e `build`.
- A versão instalada vem da primeira linha do arquivo (`// agent-vision collector X.Y.Z`) e é comparada com `COLLECTOR_VERSION`. Toda mudança no coletor incrementa essa constante.

### 5.4 Estado (RF10)
| Estado | Condição, nesta ordem |
|---|---|
| Com problema | `settings.json` que não é UTF-8 |
| Com problema | `settings.json` inválido |
| Não instalado | nenhum hook próprio |
| Desatualizado | versão instalada menor que a do app |
| Com problema | falta algum hook, `collector.mjs` ausente ou sem versão legível |
| Instalado | demais casos |

Critérios de "Com problema" aprovados pelo usuário em 2026-12-11.

### 5.5 Remoção
Sempre saem os hooks próprios e o `collector.mjs`. O backup (exigido por RNF14 também na remoção) e o `.gitignore` ficam. Apagar o histórico remove `events/` e `collector-errors.log`. Também ficam um `settings.json` com `{}`, quando ele não existia antes; já um `"hooks": {}` que existia vazio é removido. Aprovado pelo usuário em 2026-12-11.

## 6. Tratamento de erros
| Situação | Comportamento |
|---|---|
| Permissão da pasta perdida | "Acesso expirado" e "Reautorizar" com um clique (§4.7); leitura pausada |
| Pasta movida ou apagada | Aviso com "Escolher a pasta de novo" e "Remover projeto"; se só for percebido ao clicar em "Reautorizar", o clique leva a esse aviso (§4.7) |
| `settings.json` com JSON inválido ou formato inesperado em `hooks` | Instalação e remoção bloqueadas com o erro e a linha; nada é gravado |
| `settings.json` que não é UTF-8 | Instalação e remoção bloqueadas com mensagem própria; nada é gravado; "Verificar de novo" |
| Pasta `.claude` global escolhida | Recusada com mensagem própria; nada é salvo (§4.7) |
| Linha de evento inválida | Descartada e contada no diagnóstico |
| Evento de versão desconhecida | Ignorado; aviso para atualizar o app (RN-11) |
| Coletor desatualizado | Estado "desatualizado" com botão de atualizar |
| Navegador sem suporte | Tela explicando os navegadores aceitos |

## 7. Segurança
- CSP via `<meta>` (e via cabeçalho, se a hospedagem permitir): `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`.
- O acesso concedido pelo navegador é só à pasta `.claude`; os caminhos das portas são relativos a ela, e `..` ou caminho absoluto são recusados (ADR-017, RNF31).
- Toda escrita passa por um serviço com lista de caminhos permitidos (RNF04): `application/install/` e `application/agents/` (ADR-021, aceito; só o `.md` do agente aberto, por *Salvar* ou `Ctrl+S`).
- Conteúdo lido dos arquivos é sempre exibido como texto (sem `dangerouslySetInnerHTML`; instruções em Markdown renderizadas com sanitização).

## 8. Repositório
Um único pacote npm na raiz (ADR-018), sem workspaces.
```
agent-vision/
├── CLAUDE.md · TEAM.md · LICENSE
├── package.json · package-lock.json · .nvmrc
├── index.html                    # página única
├── src/                          # SPA (Vite) e código compartilhado
│   ├── ui/ · application/ · domain/ · ports/ · adapters/ · main.tsx   # camadas de §4.1
│   ├── contract/                 # tipos, schemas Zod e JSON Schema dos eventos
│   └── collector/                # fonte do coletor + testes; o build gera collector.mjs
├── e2e/                          # testes Playwright (jornadas das histórias) e axe
├── fixtures/                     # eventos e agentes de exemplo, sintéticos e anonimizados
├── csp.ts · vercel.json          # CSP do build e cabeçalhos (ADR-015)
├── vite.config.ts · vitest.config.ts · playwright.config.ts · eslint.config.js
├── tsconfig.json · tsconfig.node.json
├── docs/
│   ├── refinements/              # requisitos, arquitetura, plano, relatório do spike
│   ├── adr/                      # decisões de arquitetura
│   ├── user-stories/             # épicos e histórias
│   ├── design/                   # tokens, robôs e telas
│   └── prototypes/               # protótipos de baixa fidelidade (Fase 2)
└── .github/workflows/            # CI
```
Gerenciador: npm. Build: Vite; esbuild para gerar o coletor (Fase 3).
