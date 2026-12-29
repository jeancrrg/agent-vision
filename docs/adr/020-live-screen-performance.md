# ADR-020: Desempenho da tela Ao vivo com a fonte real (RNF10)

**Status:** Proposto · 2026-12-11 (aguarda decisão do usuário)

## Contexto
A medição do QA (`docs/refinements/manual-test-live-source.md`, seções 4.1 a 4.6) mostra que o ADR-019 cumpre o RNF07 (até 3 s) e falha o RNF10 (nenhuma tarefa > 50 ms no thread principal):

| Carga | Tarefas > 50 ms | Máximo |
|---|---|---|
| 8 chamadas | 0 | n/a |
| 500 chamadas | 95 no regime, 2 na abertura | 85 ms; 169 ms |
| 5.000 chamadas | 167 no regime, 2 na abertura | 973 ms; 1.248 ms |
| 25.000 chamadas | 1 na abertura | 8.319 ms |
| 400 arquivos de histórico | 30 no regime | 97 ms |

Leitura do código contra os números (hipóteses ainda não provadas por perfil; ver fatia F6.0):
1. **Relógio.** 95 tarefas em cerca de 100 s com 500 chamadas é uma por segundo, e com 8 chamadas não há nenhuma. `Board` chama `useNow(1000)`, repassa `now` a árvore, sequência, detalhe e lista do time, e cada render recalcula `callTree`, `callSequence` e `teamRoster` e reconcilia todos os botões. É a causa mais provável do regime.
2. **Custo quadrático na árvore.** `offsetsOf` (`call-tree.tsx`) chama `rowsIn(nodes.slice(0, index))` para cada irmão: O(n²) com cópia de array. Com n = 5.000 e n = 25.000 as chamadas do orquestrador são irmãs, e a abertura de 1,2 s e de 8,3 s é compatível com isso, além do DOM.
3. **Snapshot com tudo.** O worker envia todas as sessões, inclusive as inativas que `sessionsInProgress` descarta; a thread principal valida cada chamada (`parseUpdate`) e `callChanges` monta `JSON.stringify([sessão, chamada])` para cada chamada a cada mudança. O cenário de 400 arquivos (50 mil chamadas) reproduz as tarefas de até 97 ms.
4. **Sem limite de DOM.** 5.000 chamadas geram 10 mil botões (árvore e sequência).
5. **Worker.** Guarda todos os eventos e os ids de todos os arquivos lidos, sem teto, e faz `JSON.stringify` do snapshot inteiro a cada ciclo (`live-loop.ts`). Não trava a interface (poll de 26 ms a 5.000 chamadas), mas o heap não foi medido.
6. O corte por `lastModified` (ADR-019 item 1) não é exercitado no OPFS; em disco real, o histórico de 400 arquivos só entra se todos foram alterados nos últimos 30 minutos, o que é improvável. O ganho real do corte do histórico é, portanto, sobretudo de memória e de tamanho do snapshot.

## Decisão
Cortar o custo na ordem abaixo, por ganho esperado e risco, com uma medição antes e uma depois de cada fatia (mesmo script, mesmas cargas). A ordem só muda se o perfil da F6.0 contradisser as hipóteses 1 a 3.

1. **F6.0 Diagnóstico (sem código de produção).** O QA estende `sandbox/measure-live.mjs` com perfil de CPU do thread principal pelo protocolo de depuração (`Profiler`) e heap do worker (`Runtime.getHeapUsage` no alvo do worker). Confirma ou refuta as hipóteses 1 a 3, e mede o heap que fundamenta os tetos da F6.4. Cenários novos: 500 chamadas todas em execução, e 2 sessões ativas de 5.000 chamadas.
2. **F6.1 Relógio e renderização da lista (só UI, sem contrato).**
   - `Board` deixa de ter `now`. Um relógio compartilhado (um `setInterval` por período, enquanto houver assinante, por `useSyncExternalStore`) é assinado só por quem mostra duração em curso: chamada com `endedAt` ausente (cobre `running` e `no_signal`, as únicas em que `callDurationMs` depende de `now`). Chamada concluída não assina. A lista de sessões usa o relógio de 60 s; a lista do time pode seguir em 1 s (poucas linhas).
   - `callTree`, `callSequence` e `teamRoster` em `useMemo` pela sessão; `CallNode` e `CallItem` em `memo`, recebendo `selected` booleano e `onSelect` estável, para que trocar a seleção re-renderize só duas linhas.
   - `offsetsOf` e `rowsIn` viram uma passada linear (somas de prefixo).
3. **F6.2 Só o que a tela mostra no fio, e deduplicação barata.**
   - `createLiveReader` ganha um terceiro parâmetro de opções. Com `onlyActive: true`, `poll` devolve só sessões `active`, e o estado de um arquivo não ativo guarda apenas `offset`, `size` e `status` (sem `events`, `ids` nem `session`). Se um arquivo assim voltar a crescer (RNF07, exceção de 10 s), é relido do zero. Com `onlyActive: false` (padrão), o comportamento é o de hoje, e os testes e o histórico da Fase 6 não mudam. A entrada do worker passa `onlyActive: true`.
   - `live-loop` troca `JSON.stringify(snapshot)` por uma impressão digital por sessão (`Map<id, string>`) e por uma da lista do time; envia só se alguma mudou, se o conjunto de ids mudou ou se o time mudou.
   - `callChanges` usa `Map` aninhado (sessão, depois chamada), sem `JSON.stringify` por chamada. Comportamento do domínio inalterado.
4. **F6.3 Janela de renderização.** Função pura `domain/call-window.ts`: `windowSession(session, { limit, keepIds }) → { session, hidden }`. Mantém as `limit` chamadas de início mais recente, mais as chamadas de `keepIds` (a selecionada) e a cadeia de chamadores (`callerId`) de todas elas, para a árvore não ficar desconexa. Árvore e sequência recebem a sessão já janelada; contadores, tokens e lista do time continuam sobre a sessão completa. A tela mostra o aviso e o botão de ampliar (textos na seção "Textos propostos"). A janela vale para as listas; a cena do escritório (Fase 5b) não usa janela.
5. **F6.4 Tetos do leitor.** Três constantes em `application/live/` (valores provisórios até a F6.0 medir o heap do worker):
   - `MAX_BYTES_PER_POLL = 8 MiB`: soma dos bytes de arquivos nunca vistos, abertos em ordem de `lastModified` decrescente. O primeiro arquivo novo é sempre lido inteiro; depois do teto, os demais esperam o ciclo seguinte. Leitura incremental de arquivo já conhecido nunca é limitada (RNF07 vale para ele). O primeiro snapshot sai mais cedo, e as sessões mais recentes (as que podem estar ativas) vêm primeiro.
   - `MAX_RETAINED_BYTES = 64 MiB`: soma dos tamanhos lidos dos arquivos de sessões ativas retidas. Um arquivo que ultrapassaria o teto (visto do mais recente para o mais antigo) tem o estado descartado e entra em `oversized`; não é lido de novo enquanto o teto não permitir.
   - Chunking da primeira leitura descartado: a leitura em bloco único roda no worker (759 ms para 25 MB) e não toca a interface; o chunking exigiria `length` em `ProjectFolder.readBytes` e produziria snapshots parciais de sessão. O pico de memória é limitado pelo teto acima.
   - Contrato: `LiveSnapshot` ganha o campo opcional `oversized?: readonly string[]` (ids das sessões acima do teto). O adaptador valida o campo; a tela mostra o aviso mesmo sem sessões.
6. **F6.5 Patches (condicional, formato já decidido).** Só se, depois da F6.4, a re-medição ainda mostrar tarefa > 50 ms atribuível a clone, validação ou `callChanges` (carga de 5.000 ou 25.000 chamadas). O item 6 do ADR-019 continua valendo: sem medição, sem patch. Formato:
   - `LiveWorkerResponse` passa a ser `{ type: 'update'; update: LiveUpdate } | { type: 'patch'; patch: LivePatch }`. `update` é o snapshot completo (primeira mensagem e ressincronização); `patch` carrega `seq`, `team?`, `removed: string[]` (ids de sessões que saem) e `sessions: SessionPatch[]`.
   - `SessionPatch` = `{ id, header, calls: { upsert: AgentCall[]; removed: string[] } }`, onde `header` são os campos escalares da sessão mais `requests` (lista pequena, enviada inteira).
   - O worker mantém, por sessão, `Map<callId, impressão digital>` do que já enviou; só chamadas com impressão digital diferente entram em `upsert`.
   - Nova mensagem de entrada `{ type: 'resync' }`: o adaptador a envia se `seq` falhar ou um patch não validar; o worker responde com `update` completo.
   - O adaptador aplica o patch ao último snapshot com compartilhamento estrutural (sessão e chamada sem mudança mantêm a mesma referência) e entrega ao `listener` o mesmo `LiveUpdate` de hoje.
   - Pré-requisito a conferir pelo `web-engineer-agent`: nenhum consumidor depende da ordem do array `calls` (`callSequence`, `callTree` e `teamRoster` ordenam por início). Se algum depender, o patch leva `order: string[]` quando a ordem mudar.

**O que não muda em nenhuma fatia:** `LiveFeed`, `LiveUpdate`, `subscribe`, `demo-live-feed.ts` (continua mandando todas as sessões; a tela continua chamando `sessionsInProgress`, que é idempotente) e `contract/`. Por isso não há quebra de tela, demo ou teste: a única adição de contrato é o campo opcional `oversized`, e o protocolo do worker só muda na F6.5, atrás do adaptador.

## Como medir
- Mesmo script e mesmas cargas da seção 2 do relatório do QA, mais os dois cenários da F6.0 e um cenário "arquivo acima do teto" (por exemplo 80 MB numa sessão ativa).
- Metas (RNF10, `requirements.md`): **zero tarefas > 50 ms** no thread principal, na abertura e no regime, em baseline, 500 e 5.000 chamadas e histórico de 400 arquivos. Para 25.000 chamadas, a meta é a mesma se o usuário aceitar a pergunta 3; senão, a carga fica fora do limite suportado e o teste verifica que o aviso aparece.
- Metas de apoio (propostas, não são requisitos): RNF07 p95 ≤ 2.500 ms a 5.000 chamadas (hoje 2.909); poll do worker p95 ≤ 100 ms a 5.000 chamadas; heap do worker registrado por carga e abaixo de 256 MB com o teto de 64 MiB (a confirmar na F6.0).
- O QA repete a medição depois de cada fatia com `MEASURE_ONLY` na carga que a fatia atinge, e a matriz completa depois da F6.4 (e da F6.5, se houver). Também refaz o roteiro manual M7 e M9 em disco real, que o OPFS não exercita.

## Textos propostos (decisão de produto, pendente; vão para `ui/texts.ts`)
- Janela: "Mostrando as {n} chamadas mais recentes de {total}." e botão "Mostrar mais {passo}".
- Teto de leitura, uma sessão: "Uma sessão passou do limite de leitura (64 MB de eventos) e não é mostrada. Os eventos continuam gravados no arquivo."
- Teto de leitura, várias: "{n} sessões passaram do limite de leitura (64 MB de eventos) e não são mostradas. Os eventos continuam gravados nos arquivos."
- O aviso usa ícone, texto e `role="status"`, nunca só cor. Não há quadro no design system para eles: montar com tokens e kit e listar o desvio na entrega.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Patches antes de tudo | A causa mais provável é o relógio e a árvore quadrática, que patch nenhum resolve; adiciona protocolo e ressincronização sem medição que o isole |
| Virtualização de lista | Árvore em SVG aninhado e sequência com altura variável tornam a virtualização cara e frágil para teclado e leitor de tela; exigiria dependência ou código próprio. A janela por recência é mais simples e mantém todo o conteúdo acessível em DOM |
| Renderização concorrente (`startTransition`, `useDeferredValue`) como solução | Fatia o render, mas não o commit nem o custo por segundo; fica como reforço da F6.3 se a medição pedir |
| Chunking da primeira leitura | Ver F6.4: ganho de memória pequeno, exige mudar a porta e gera snapshot parcial |
| Truncar eventos antigos da sessão para caber no teto | Quebra a reconstrução (RN-04, RN-08: tokens somados) em silêncio |
| `Web Worker` para a projeção da árvore e da sequência | Move regra de visualização para o worker; a janela e a memoização resolvem na interface |
| Reduzir o RNF10 ou o limite do teste | Proibido mascarar resultado; qualquer mudança de requisito é do usuário |

## Consequências
- (+) A tela fica independente do tamanho da sessão: custo por segundo proporcional às chamadas em execução; custo por mudança proporcional à janela.
- (+) A memória do worker passa a ser proporcional às sessões ativas e tem teto.
- (+) O snapshot estruturalmente compartilhado (F6.5) e a janela pura favorecem a cena da Fase 5b: ela lê o mesmo `LiveSnapshot`, seleciona por referência o que mudou e não usa janela nem o relógio de 1 s (anima por conta própria). Contadores e time seguem sobre a sessão completa.
- (−) Com a janela, o usuário não vê as chamadas mais antigas de sessões grandes sem ampliar.
- (−) Sessão acima do teto deixa de ser acompanhada, com aviso.
- (−) Sessão que sai de `active` deixa de gerar anúncio `aria-live` de "sem sinal" (hoje `callChanges` o anuncia, embora a sessão já esteja oculta). Mudança de comportamento a confirmar (pergunta 4).
- (−) Os tetos são provisórios até a F6.0 medir o heap do worker.

## Perguntas ao usuário
1. Aceita mostrar só as chamadas mais recentes (N inicial 100, a calibrar pela medição) com "Mostrar mais", em vez de todas?
2. Aceita o teto de 64 MiB de eventos retidos e o aviso ao atingi-lo? O texto proposto serve?
3. O RNF10 deve valer também com 25.000 chamadas numa sessão, ou o limite suportado é 5.000?
4. Aceita que sessão que deixa de estar ativa não anuncie mais "sem sinal" no `aria-live`?
