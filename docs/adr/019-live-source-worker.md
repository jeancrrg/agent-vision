# ADR-019: Fonte real da tela Ao vivo: motor de leitura e Web Worker

**Status:** Aceito · 2026-12-11 (decisão do usuário)

## Contexto
Só o modo demonstração tem `OpenedProject.live` (`demo-live-feed.ts`). Um projeto aberto pelo catálogo precisa de um `LiveFeed` que leia `events/*.jsonl` da pasta `.claude` de forma incremental (ADR-005, RNF09), projete as sessões (RN-01 a RN-06) sem travar a interface (RNF10, ADR-006) e nunca saia da pasta `.claude` (ADR-017). O domínio (`projectSession`, `readEventLines`) já existe; faltam o leitor, a leitura dos agentes, o worker e o adaptador da thread principal.

## Decisão
1. **Motor sem timer e sem worker em `application/live/`.** `createLiveReader(folder: ProjectFolder)` guarda por arquivo `{ offset, rest, ids, events }` e expõe `poll(now, { full })`, que devolve o `LiveSnapshot`. Usa só `ProjectFolder` e o domínio; roda igual com a pasta em memória (testes e demonstração) e dentro do worker.
   - Só os bytes após o offset (`readBytes(path, offset)`); `rest` (linha sem `\n` final) é prefixado à leitura seguinte.
   - `size` menor que o offset descarta o estado do arquivo e relê do zero. Arquivo apagado sai do snapshot.
   - Eventos repetidos (mesmo `id`) são descartados na entrada; linha inválida não interrompe (já garantido por `readEventLines`).
   - Cada `poll` reprojeta com o `now` recebido as sessões `active`; as demais só quando há bytes novos. Assim "sem sinal" e "inativa" mudam sem bytes novos (RN-02, RN-05).
   - Com `full: false`, só arquivos de sessão `active` ou ainda não vistos são consultados; com `full: true`, todos (inativos a cada 10 s).
   - Arquivo nunca visto com `lastModified` anterior a `now - inactiveMs` não é lido, com `full` verdadeiro ou falso: a sessão seria `inactive`, que a tela Ao vivo não mostra (`sessionsInProgress`). Se o arquivo mudar, `lastModified` passa do corte e ele é lido por inteiro na leitura seguinte. O corte não depende do ciclo, então o primeiro `poll` (que pode ser `full`) continua barato e a abertura não relê o histórico sem cache.
   - `full: true` difere de `full: false` só ao consultar também os arquivos já conhecidos cuja sessão não está `active` (detecta bytes novos neles, de forma incremental). Assinatura de `poll` inalterada; a regra do corte vale quando `known === undefined`, antes de ler, em `refresh`.
2. **Time mínimo.** `application/live/team-names.ts` lê `agents/*.md`, relê só se `lastModified` mudou, e extrai o nome da linha `name:` do frontmatter (senão o nome do arquivo), sem a dependência `yaml`. `LiveSnapshot.team` continua `readonly string[]`: cor e ícone derivam do nome em `agentLook`, em todas as telas. O modelo fica para a US-05, que passa `team` a objetos; até lá a tela Ao vivo não o mostra.
3. **Ciclo no worker.** `worker/live-loop.ts` encadeia `setTimeout` (não `setInterval`) de 2 s depois do fim do `poll` anterior, com `full: true` a cada 10 s; pausa com a aba oculta e faz um `poll` imediato ao voltar. O worker não enxerga `document`, então a thread principal envia a visibilidade. Erro no `poll` encerra o ciclo e envia `{ status: 'error' }`; "tentar de novo" é uma nova inscrição.
4. **Protocolo** em `ports/live-worker-protocol.ts` (única camada que adaptador e worker podem importar sem mudar as fronteiras): mensagens de entrada `open` (com o handle), `visibility`, `refresh` e `close`; de saída `update` (um `LiveUpdate`). O handle `FileSystemDirectoryHandle` é clonável e vai em `open`; o worker o abre com `createFsAccessProjectFolder`.
5. **Adaptador `adapters/live-worker/`** implementa `LiveFeed`: cria o worker na primeira inscrição, o encerra na última e repassa a visibilidade da aba. A UI continua só conhecendo `LiveFeed`. O catálogo recebe uma fábrica `createLiveFeed(grant: FolderGrant): LiveFeed` por dependência e preenche `OpenedProject.live`; `main.tsx` a compõe.
6. **Snapshot completo, não patch.** Cada mensagem é o `LiveSnapshot` completo, enviada só se mudou. Patches ficam para quando a medição de RNF10 mostrar necessidade.
7. **Cache IndexedDB adiado** para a Fase 6 (histórico). O risco é a abertura reler todo o conteúdo dos arquivos recentes; o corte por `lastModified` do item 1 o limita. RNF07 e RNF10 são medidos no sandbox; se falharem, o cache entra por nova decisão.
8. **CSP:** `worker-src 'self'` já existe em `vercel.json`; nenhuma diretiva muda.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Leitor na thread principal, sem worker | Descumpre ADR-006 e arrisca RNF10 com históricos grandes. Continua possível como contingência, pois o motor é o mesmo |
| Leitor dentro do adaptador `fs-access` | Mistura regra de leitura com a API do navegador e impede testar com a pasta em memória |
| Timer dentro de `application/` | Torna o motor difícil de testar; o ciclo é política de execução do worker |
| Protocolo em `worker/` importado pelo adaptador | Exige mudar as fronteiras do lint; `ports/` resolve sem isso |
| Patches desde já | Complexidade sem medição que a justifique |
| Cache IndexedDB agora | Invalidação e estado congelado de "sem sinal" sem necessidade comprovada |
| `yaml` para o frontmatter agora | Dependência nova só para um campo; a US-05 decide |

## Consequências
- (+) Motor testado sem navegador; worker e adaptador finos.
- (+) Nenhuma rede, nenhuma leitura fora de `.claude/agents` e `.claude/agent-vision/events`.
- (−) Permissão da pasta lida no worker: a concessão feita na thread principal deve valer no worker. NÃO VALIDADO; confirmar no E2E e, se falhar, usar o motor na thread principal.
- (−) Mudança de `time`/modelo na US-05 altera `LiveSnapshot.team`.
