# Fonte real da tela Ao vivo: medições e roteiro manual

> Versão 1.0 · 2026-12-11 · Dono: `qa-engineer-agent` · Escopo: Fase 5, fatia F5 (ADR-019), US-14, US-16, US-17, RNF07, RNF09, RNF10.

## 1. Resumo e veredito

| Item | Veredito |
|---|---|
| Premissa do ADR-019 (handle clonado por `postMessage` e lido no worker) | Validada **só com pasta do OPFS**. Pasta real em disco continua `NÃO VALIDADO` (seção 5) |
| RNF07 (atraso ≤ 3 s no p95, aba visível) | Cumpre com 8 e 500 chamadas e com 50 MB de histórico (OPFS; não validado em disco real, M9). **No limite** com 5.000 chamadas (p95 2,4 s; um valor de 3,5 s acima do teto) |
| RNF10 (nenhuma tarefa > 50 ms no thread principal) | **Não cumpre** a partir de 500 chamadas numa sessão e com 400 arquivos de histórico. Cumpre com 8 chamadas |
| RNF09 (só os bytes após o offset salvo a cada poll) | **NÃO MEDIDO** (bytes lidos por poll) |
| Teto de memória do leitor | Não existe e **não foi medido** no worker (seção 4.4). Recomendação na seção 4 |

## 2. Método

- Script: `sandbox/measure-live.mjs`, que abre o app buildado (`vite build` + `vite preview`) num Chromium do Playwright, com seletor de pasta substituído por uma pasta do OPFS chamada `.claude`. Eventos 100% sintéticos, gerados pelo script (nenhum dado real, nenhum caminho local, nenhum texto de prompt, resposta ou código).
- O app é aberto pela interface (Projetos, adicionar, Configurar monitoramento, Ao vivo), com o Web Worker real.
- **Primeira renderização:** do clique em "Ao vivo" até o primeiro botão de chamada existir no DOM (`MutationObserver` na página).
- **Tempo de poll no worker:** o script injeta, só na medição, um prelúdio no início do script do worker (rota do Playwright), que mede o intervalo entre o início do poll e o agendamento do seguinte, mais o tempo do `open` até a primeira mensagem. Nenhum arquivo de produção foi alterado.
- **Tarefas longas do thread principal:** `PerformanceObserver` de `longtask` (limite fixo de 50 ms da plataforma, igual ao do RNF10). Contadas só depois do clique em "Ao vivo", separando a abertura (até 1 s depois da primeira renderização) do regime (depois disso). Tarefas longas do worker não são expostas pela plataforma; o que se mede é a duração do poll.
- **RNF07:** o script acrescenta três eventos (`agent_call`, `agent_link`, `agent_start`) ao arquivo da sessão e mede, com `Date.now()`, do fim da escrita (`close()` do stream) até o botão da chamada aparecer na tela. 30 iterações por cenário (`MEASURE_ITERATIONS=30`), com atraso aleatório de 0 a 2 s antes de cada uma, para varrer todas as fases do ciclo de 2 s.
- Os cenários:

| Cenário | Conteúdo |
|---|---|
| baseline | 1 sessão ao vivo, 8 chamadas, 7,7 KB |
| 500 chamadas | 1 sessão ao vivo, 500 chamadas (cerca de 2 mil eventos), 0,5 MB |
| 5.000 chamadas | 1 sessão ao vivo, 5.000 chamadas, 5,0 MB |
| 25.000 chamadas | 1 sessão ao vivo, 25.000 chamadas (cerca de 100 mil eventos), 25,3 MB; sem RNF07 |
| histórico | 1 sessão ao vivo de 8 chamadas + 400 arquivos de sessões antigas de 125 chamadas, 50,1 MB no total |

## 3. Ambiente

| Item | Valor |
|---|---|
| Sistema | Windows 11 Pro 10.0.26300 |
| Navegador | Chromium 159.0.8154.6 do Playwright, headless |
| Node | 22.13.0 |
| App | build de produção (`vite build`) servido por `vite preview` |
| Pasta | OPFS (sem disco real, sem antivírus, sem outro processo gravando) |
| Máquina | máquina de desenvolvimento, sem isolamento de carga; outros processos podem ter rodado |

Limitação do OPFS: o `lastModified` dos arquivos é o instante da gravação, então o corte do ADR-019 item 1 (arquivo antigo e nunca lido não é aberto) **não é exercitado**: no cenário "histórico" os 400 arquivos antigos são lidos por inteiro na primeira leitura, que é o pior caso. Em disco real, arquivos com mais de 30 minutos sem alteração não seriam abertos.

## 4. Resultados

Todos os números abaixo são saída real de uma única execução do script com `MEASURE_ITERATIONS=30` (30 iterações de latência por cenário; o cenário de 25.000 chamadas não mede latência). Esta execução substituiu as anteriores: a primeira versão deste documento dizia 30 iterações, mas o padrão do script é 20 e não há registro confiável de qual valor foi usado, então os números antigos foram descartados. Os números variam de uma execução para outra (a máquina não é isolada); por isso o veredito de "No limite" vale também para os cenários próximos do teto.

### 4.1. RNF07: do evento gravado até a tela (ms, 30 iterações)

| Cenário | p50 | p95 | máx | Acima de 3.000 ms | Limite | Veredito |
|---|---|---|---|---|---|---|
| baseline | 1.076 | 1.808 | 1.913 | 0 | p95 ≤ 3.000 | Cumpre |
| 500 chamadas | 1.101 | 1.965 | 2.030 | 0 | p95 ≤ 3.000 | Cumpre |
| 5.000 chamadas | 1.179 | 2.387 | 3.460 | 1 de 30 | p95 ≤ 3.000 | p95 cumpre; **um valor de 3.460 ms acima do teto**. Nesta carga a interface está travada (4.2), então o veredito é frágil |
| histórico (400 arquivos) | 1.146 | 2.265 | 2.272 | 0 | p95 ≤ 3.000 | Cumpre |

A exceção do RNF07 (sessão inativa que volta a escrever, até 10 s) **não foi medida**.

Limites da prova automática de visibilidade: o teste de pausa prova a ausência de atualização com uma espera limitada de 3,5 s (um poll a cada 2 s teria tempo de aparecer nesse prazo; ausência provada só nessa janela). O stub troca `document.visibilityState` e dispara `visibilitychange`, que é o que `src/main.tsx:52` lê (`document.visibilityState === 'visible'`); não prova o comportamento do navegador ao minimizar ou trocar de aba (M5).

### 4.2. RNF10: thread principal (tarefas longas, > 50 ms, depois de abrir a tela)

| Cenário | Durante a abertura (contagem, máx, total ms) | No regime (contagem, máx, total ms) | Veredito (limite: nenhuma > 50 ms) |
|---|---|---|---|
| baseline | 0 | 0 | Cumpre |
| 500 chamadas | 2, 195 ms, 345 | 104, 115 ms, 8.543 | **Não cumpre** |
| 5.000 chamadas | 2, 1.867 ms, 3.567 | 371, 1.540 ms, 386.689 | **Não cumpre** (interface praticamente travada) |
| 25.000 chamadas | 2, 11.966 ms, 23.601 | 0 | **Não cumpre** (tarefa de 12 s na abertura) |
| histórico (400 arquivos) | 1, 79 ms, 79 | 30, 161 ms, 3.678 | **Não cumpre** |

### 4.3. Primeira renderização e poll do worker

| Cenário | 1ª renderização (ms) | 1º poll no worker (ms) | Polls seguintes no worker p50 / p95 / máx (ms) |
|---|---|---|---|
| baseline | 102 | 14,8 | 6,1 / 8,2 / 26,1 |
| 500 chamadas | 246 | 38,9 | 9,1 / 13 / 13,7 |
| 5.000 chamadas | 2.010 | 242 | 36,7 / 48,7 / 74 |
| 25.000 chamadas | 13.100 | 1.037 | 170 / 294,5 / 294,5 (14 polls) |
| histórico (400 arquivos) | 3.838 | 3.679 | 89,4 / 518 / 656 |

O poll do worker não bloqueia a interface; o primeiro poll com 50 MB de histórico leva 3,7 s e a primeira renderização desse cenário, 3,8 s.

### 4.4. Memória

| Cenário | Heap do thread principal (MB) |
|---|---|
| baseline | 16 |
| 500 chamadas | 111 |
| 5.000 chamadas | 368 |
| 25.000 chamadas | 2.499 |
| histórico | 169 |

**Heap do worker: NÃO MEDIDO.** `performance.memory` não existe em workers neste Chromium. O leitor guarda todos os eventos válidos de cada arquivo e os ids (`FileState.events` e `ids`) e lê o arquivo inteiro na primeira leitura; sem teto, o worker cresce com o tamanho do histórico recente. O cenário "histórico" (50 MB em disco) o exercitou sem falha, mas sem número.

**Estado "leitura indisponível"** (projeto sem `live`): na composição atual (`src/main.tsx`) o catálogo sempre recebe `createLiveFeed` e a demonstração sempre tem `live`, então esse estado não é alcançável na prática; só o teste unitário o exercita. Não foi acrescentado teste de axe para ele.

### 4.5. Causas prováveis (hipóteses, não provadas)

Não foi alterado código de produção nem instrumentado o thread principal; as causas abaixo vêm da leitura do código e do padrão dos números.

1. **Re-renderização por segundo.** `Board` usa `useNow(1000)` e recebe todas as chamadas; com 500 chamadas o regime tem cerca de uma tarefa longa por segundo (104 na janela medida), até 115 ms. Com 8 chamadas, nenhuma.
2. **Snapshot com todas as sessões.** `LiveSnapshot.sessions` inclui as sessões inativas e encerradas, e a tela só mostra as em andamento. No cenário "histórico", com 8 chamadas visíveis, há tarefas longas de até 161 ms a cada mudança, compatíveis com clonar e validar (`parseUpdate`) 50 mil chamadas de sessões que a tela descarta.
3. **DOM sem limite.** Árvore e sequência renderizam todas as chamadas (5.000 chamadas geram 10 mil botões; 25.000 geram 50 mil).

### 4.6. Recomendações (decisão do tech lead e do `architect-agent`)

1. RNF10 falha em carga plausível (500 chamadas numa sessão; 400 sessões de histórico). Tratar antes de fechar a Fase 5, ou registrar o limite aceito por decisão do usuário.
2. Enviar da thread do worker só as sessões em andamento (ou patches, ADR-019 item 6, que a medição agora justifica); o histórico da Fase 6 usa canal próprio.
3. Atualizar só os relógios das chamadas em execução, em vez de reconciliar a lista inteira a cada segundo, e limitar ou virtualizar a lista de chamadas.
4. Definir um teto de memória do leitor por decisão (por exemplo, bytes ou eventos retidos por arquivo e no total, e o que fazer ao estourar). Este relatório fornece os volumes (5 MB e 50 MB sem falha), mas não mede o heap do worker; medir antes de fixar o número (por exemplo, com o protocolo de depuração do Chrome).
5. Repetir a medição depois de qualquer correção com o mesmo script: `npm run build`, `npx vite preview --port 4174 --strictPort` e `MEASURE_ITERATIONS=30 node sandbox/measure-live.mjs` (variáveis `MEASURE_ONLY`, `MEASURE_ITERATIONS`).

## 5. Roteiro manual (pendente, não executado)

Nada desta seção foi feito. A prova automática usa uma pasta do OPFS, que nunca pede permissão e não tem as regras de uma pasta em disco.

| # | Passo | Resultado esperado | Estado |
|---|---|---|---|
| M1 | No Chrome, escolher uma pasta `.claude` real pelo seletor de verdade, conceder leitura e escrita, adicionar o projeto e abrir Ao vivo com o Claude Code rodando | Time, árvore e sequência aparecem; sem erro. Prova de que a permissão concedida na thread principal vale no worker (premissa do ADR-019) | **PENDENTE** |
| M2 | Fechar o Chrome, abrir de novo, reabrir o projeto, conceder o acesso se pedido e abrir Ao vivo | Leitura volta a funcionar; sem tela de erro | **PENDENTE** |
| M3 | Com Ao vivo aberto, revogar a permissão da pasta nas configurações do site | A tela mostra o estado de erro; "Tentar de novo" volta a funcionar depois de conceder de novo | **PENDENTE** |
| M4 | Com o coletor real gravando (Claude Code com um pedido, duas chamadas paralelas e um subagente aninhado), acompanhar a tela | Cada evento aparece em até 3 s, sem linha parcial lida como evento | **PENDENTE** |
| M5 | Trocar de aba do navegador e minimizar a janela com chamadas em andamento; voltar | Leitura pausa (conferir no gerenciador de tarefas do Chrome) e retoma com atualização imediata | **PENDENTE** |
| M6 | Deixar uma chamada sem término por mais de 15 minutos com a sessão silenciosa | "Sem sinal" aparece com ícone e texto sem novos bytes | **PENDENTE** |
| M7 | Pasta `.claude` com histórico antigo real de vários dias (arquivos com data de modificação antiga) | Abertura rápida: arquivos com mais de 30 minutos sem alteração não são abertos (corte do ADR-019 item 1, que o OPFS não consegue exercitar) | **PENDENTE** |
| M8 | Repetir M1 e M4 no Edge e, quando houver, no Linux | Mesmo resultado | **PENDENTE** |
| M9 | Repetir a medição da seção 4 em disco real (NTFS, antivírus ativo) | Números comparáveis aos da seção 4 | **PENDENTE** |
| M10 | Exceção do RNF07: sessão inativa (mais de 30 min) que volta a escrever | Aparece em até 10 s | **PENDENTE** |

## 6. Cobertura automática desta fatia

Arquivos `e2e/live-real.spec.ts` e `e2e/live-real-harness.ts`; execução e contagem no relatório da entrega.

| Item pedido | Teste |
|---|---|
| Worker real, handle clonado, permissão no worker, dados reais (OPFS) | `should show the team, tree and sequence from the real folder when the worker reads it` |
| Eventos em tempo real em até 3 s; início, fim, paralelas, aninhado, tokens | `should show new events within three seconds when they are appended while the screen is open` |
| Sem sinal com ícone e texto | `should mark the call without signal with icon and text when the session is silent for 15 minutes` |
| Pasta sem `events/`: estado vazio, não erro | `should show the empty state and not an error when the folder has no events` |
| Pasta que não é `.claude`: recusada pelo catálogo e pelo worker | `should refuse a folder not named .claude without starting the worker when the project is added`, `should answer with an error when the worker receives a handle not named .claude` |
| Visibilidade da aba | `should pause the reading when the tab is hidden and resume it when the tab is visible again` |
| Nome de arquivo e linhas inválidas | `should keep the screen working when files have invalid names or invalid lines` |
| Sair da tela encerra o worker | `should stop the worker when the user leaves the live screen` |
| Erro do worker e "tentar de novo" | `should show the error state and read again when the worker fails and the user tries again` (a falha é injetada por rota do Playwright no script do worker) |
| Nenhuma escrita no projeto | `should not write anything in the project folder when the screen reads new events` |
| axe, dados e vazio, claro e escuro | `should have no serious accessibility violations when the screen has data ...` e `... when the screen is empty ...` |
