# agent-vision: especificação de requisitos

> Versão 2.12 · 2026-12-30 · Status: **aprovado**
> 2.12: configuração pela raiz do projeto, hooks em `.claude/settings.local.json` e dados em `agent-vision/`; RNF02 passa a ser conferido manualmente.
> 2.11: o design system definitivo (`docs/design/`) passa a definir as telas do MVP (plano 3.1). Descartados RF23, RF24, RF26 e RF28 (sem prancha); RF18 inclui as sessões encerradas do dia; RF27 segue a prancha de apresentação; novos RF32 (cor do agente) e RF33 (instruções do agente); RNF04 e RN-14 passam a permitir a gravação das instruções em `.claude/agents/<nome>.md` (ADR-021).
> 2.10: RN-05 mantém "sem sinal" quando a sessão encerrada reabre; RNF07 ganha exceção para sessão inativa que volta a escrever.
> 2.9: RN-05 passa a cobrir a sessão encerrada com chamada aberta.
> Arquitetura em [`architecture.md`](architecture.md), plano em [`implementation-plan.md`](implementation-plan.md), decisões em [`adr/`](../adr/), histórias em [`user-stories/`](../user-stories/).
> Documento escrito do zero. Não usa código, telas nem times de agentes de outros projetos como referência.
> 2.1: fluxo esperado e aderência saíram do MVP. Quem confere se o orquestrador chamou os agentes certos é o próprio usuário, olhando a visualização.
> 2.4: escritório virtual em pixel art entra no MVP (ADR-016); contrato ganha o evento `agent_link` (Fase 0).
> 2.5: acesso restrito à pasta `.claude` (ADR-017).
> 2.7: a RN-07 passa a permitir a marca `tokensPending`.
> 2.6: autorizada a leitura do transcript pelo coletor para contar tokens.

## Regra principal
Em qualquer projeto monitorado, o agent-vision guarda o acesso **somente à pasta `agent-vision/`**, na raiz do projeto. A raiz é pedida só para configurar e remover, e em `.claude/` só o `settings.local.json` é alterado (RN-14, RNF31).

## 1. Visão do produto

### 1.1 Problema
Quem trabalha com um time de agentes (um orquestrador que delega para subagentes especializados) só tem o terminal para acompanhar o trabalho. O terminal mostra uma chamada de cada vez e não deixa ver com clareza:

1. **Quais agentes o orquestrador chamou, em que ordem e para fazer o quê.**
2. Quais agentes estão rodando agora, quem chamou quem e há quanto tempo.
3. Quanto cada agente consumiu de tokens.
4. Ao longo do tempo, quais agentes são mais usados e quais nunca são chamados.

### 1.2 Proposta
O agent-vision é uma aplicação web que roda no navegador e lê uma pasta de projeto no computador do usuário. Mostra o time de agentes como robôs num escritório virtual, acompanha as sessões ao vivo (cena do escritório, árvore e sequência de chamadas do orquestrador) e guarda o histórico. O usuário observa e tira as próprias conclusões; o app não julga se o orquestrador agiu certo. Nenhum dado sai do computador do usuário.

### 1.3 Objetivos mensuráveis do MVP
| ID | Objetivo | Métrica de sucesso |
|---|---|---|
| OBJ-1 | Mostrar o que o orquestrador fez | 100% das chamadas de agente de uma sessão monitorada aparecem na sequência, com chamador, descrição e duração |
| OBJ-2 | Acompanhar ao vivo | Agente aparece como ativo em até 3 s depois de iniciado (p95) |
| OBJ-3 | Medir consumo | Tokens por agente batem com a soma dos transcripts (diferença 0) |
| OBJ-4 | Privacidade | 0 requisições de rede depois do carregamento do site; nenhum prompt gravado |
| OBJ-5 | Adoção simples | Do primeiro acesso ao monitoramento instalado em até 2 minutos, sem terminal |

### 1.4 Escopo do MVP
**Dentro:** usuário único; Claude Code como única fonte de eventos; vários projetos salvos, um aberto por vez; as telas do design system (`docs/design/`): projetos, instalação, ao vivo, time, resumo, modo apresentação, navegador sem suporte e estados vazios e de erro.

**Fora (pós-MVP):** toda tela sem prancha no design system (histórico de sessões e detalhe, limpeza de histórico, diagnóstico); fluxo esperado e avaliação automática de aderência (veredito); login e times de pessoas; acesso por outro dispositivo; outras ferramentas (Copilot, Codex, Cursor); importar sessões anteriores à instalação; custo em moeda; IA dentro do app; aplicativo mobile; Firefox e Safari (sem File System Access API).

## 2. Personas

| Persona | Descrição | Necessidade principal |
|---|---|---|
| **Dev orquestrador** (principal) | Desenvolvedor que define um time de agentes no projeto e delega tarefas a ele pelo Claude Code | Ver o que o orquestrador está fazendo com o time e quanto isso custa |
| **Espectador** (secundária) | Colega ou gestor que assiste a uma demonstração | Entender o time e a execução numa tela limpa, sem detalhes técnicos |

## 3. Glossário

| Termo | Definição |
|---|---|
| **Projeto** | Um repositório configurado pela sua raiz e acompanhado pela pasta `agent-vision/` |
| **Agente** | Arquivo `.claude/agents/<nome>.md` com frontmatter (nome, descrição, modelo, ferramentas) e instruções |
| **Time** | Conjunto dos agentes de um projeto mais o orquestrador |
| **Orquestrador** | Quem conduz a sessão principal do Claude Code e delega aos agentes |
| **Sessão** | Uma sessão do Claude Code, identificada por `session_id`. É a unidade que o app agrupa e mostra |
| **Pedido** | Mensagem enviada pelo usuário dentro de uma sessão |
| **Chamada** | Uma invocação de agente, com início, fim, chamador, descrição e tokens |
| **Sequência de chamadas** | Lista em ordem de início das chamadas de uma sessão, agrupadas pelo pedido que as originou |
| **Evento** | Registro gravado pelo coletor num arquivo JSONL |
| **Coletor** | Script de hook instalado no projeto que grava os eventos |
| **Sem sinal** | Chamada iniciada sem registro de término dentro do prazo |

## 4. Requisitos funcionais

Prioridade MoSCoW: **M** (must), **S** (should), **C** (could).

### 4.1 Projetos
| ID | Requisito | Prior. | História |
|---|---|---|---|
| RF01 | Adicionar projeto escolhendo a pasta raiz dele no seletor do navegador, informando um nome; pasta global, `.claude` ou `agent-vision/` é recusada | M | US-01 |
| RF02 | Lembrar os projetos adicionados e reabrir o último; pedir nova autorização com um clique quando o navegador exigir | M | US-02 |
| RF03 | Listar, trocar, dar apelido e remover projeto da lista. Remover não apaga arquivos | M | US-03 |
| RF04 | Detectar navegador sem suporte e explicar o que usar | M | US-04 |

### 4.2 Time
| ID | Requisito | Prior. | História |
|---|---|---|---|
| RF05 | Ler `.claude/agents/*.md`: nome, descrição, modelo, ferramentas e instruções | M | US-05 |
| RF06 | Mostrar o time em cartões e abrir o detalhe de cada agente | M | US-05 |
| RF07 | Atualizar o time sozinho ao criar, editar ou apagar um agente | M | US-06 |
| RF08 | Mostrar arquivo de agente inválido com o motivo, sem escondê-lo | S | US-07 |
| RF09 | Definir o nome de exibição do orquestrador do projeto (padrão: "Orquestrador") | S | US-08 |
| RF32 | Escolher a cor de cada agente entre as 12 do design system, por projeto, sem cor repetida no time; a escolha fica no navegador e não altera o arquivo do agente | S | US-25 |
| RF33 | Ver e editar as instruções de um agente; gravar em `.claude/agents/<nome>.md` só ao salvar, sem sobrescrever mudança feita no disco (ADR-021) | S | US-26 |

### 4.3 Monitoramento (instalação)
| ID | Requisito | Prior. | História |
|---|---|---|---|
| RF10 | Mostrar o estado do monitoramento: não instalado, instalado, desatualizado ou com problema | M | US-09 |
| RF11 | Instalar: mostrar as mudanças antes, pedir confirmação, fazer cópia temporária, acrescentar hooks e a regra de proteção a `.claude/settings.local.json`, criar `agent-vision/` com um `.gitignore` próprio | M | US-09 |
| RF12 | Atualizar o coletor quando houver versão nova | S | US-10 |
| RF13 | Desinstalar removendo só o que o app acrescentou, com opção de manter ou apagar o histórico | M | US-11 |

### 4.4 Coleta (coletor)
| ID | Requisito | Prior. | História |
|---|---|---|---|
| RF14 | Gravar os eventos de ciclo de vida: início e fim de sessão, pedido, chamada de agente, início e fim de agente, fim de turno | M | US-12 |
| RF15 | Calcular tokens (entrada, saída, leitura e escrita de cache) por chamada e do orquestrador | M | US-13 |
| RF16 | Gravar só os campos permitidos (RN-07) | M | US-12 |
| RF17 | Marcar pedidos gerados automaticamente pelo Claude Code, para não contá-los como pedidos do usuário | S | US-12 |

### 4.5 Ao vivo
| ID | Requisito | Prior. | História |
|---|---|---|---|
| RF18 | Listar sessões em andamento e as encerradas do dia | M | US-14 |
| RF19 | Mostrar a árvore de chamadas (quem chamou quem) com agentes ativos, duração em curso e descrição da tarefa | M | US-14 |
| RF20 | Mostrar a sequência de chamadas do orquestrador em ordem de início, agrupada por pedido, com o agente chamado, a descrição e o estado | M | US-15 |
| RF21 | Mostrar tokens de cada chamada assim que ela termina, e o total da sessão | M | US-16 |
| RF22 | Mostrar o estado "sem sinal" (RN-05) | M | US-17 |

### 4.6a Escritório virtual
| ID | Requisito | Prior. | História |
|---|---|---|---|
| RF29 | Mostrar na aba Ao vivo uma cena de escritório em pixel art: orquestrador e um robô por agente, com aparência determinística pelo nome e estado visível (ativo, concluído, aguardando, nunca chamado, sem sinal) | M | US-23 |
| RF30 | Mostrar a delegação na cena: agente chamado vai à mesa de reunião, linha do chamador ao chamado enquanto a chamada dura, balões com a descrição e etiquetas com estado e tempo | M | US-24 |
| RF31 | Sincronizar a seleção entre cena, árvore e sequência | S | US-23 |

### 4.6 Histórico e análise
| ID | Requisito | Prior. | História |
|---|---|---|---|
| RF23 | ~~Listar sessões com filtros por período e por agente chamado~~ **Descartado em 2.11: sem prancha no design system.** | M | US-18 |
| RF24 | ~~Detalhe da sessão: linha do tempo, árvore e sequência de chamadas, tokens~~ **Descartado em 2.11: sem prancha no design system.** | M | US-18 |
| RF25 | Resumo do time por período: chamadas e tokens por agente, agentes mais e menos usados, agentes nunca chamados | S | US-19 |
| RF26 | ~~Apagar o histórico anterior a uma data~~ **Descartado em 2.11: sem prancha no design system.** | C | US-20 |

### 4.7 Apresentação e diagnóstico
| ID | Requisito | Prior. | História |
|---|---|---|---|
| RF27 | Modo apresentação em 1920×1080, aberto por `?apresentacao=1`: só o escritório e o quadro de pedidos, fonte grande, sem detalhes técnicos; `Esc` sai | C | US-21 |
| RF28 | ~~Painel de diagnóstico: versão do coletor, último evento recebido, linhas descartadas, erros do coletor~~ **Descartado em 2.11: sem prancha no design system.** | S | US-22 |

## 5. Requisitos não funcionais

### 5.1 Privacidade e segurança
| ID | Requisito | Verificação |
|---|---|---|
| RNF01 | O coletor grava só os campos da lista permitida (RN-07). Prompts, respostas, código e entradas de ferramentas nunca são gravados | Teste do coletor com payload real: nenhum campo fora da lista |
| RNF02 | Depois de carregado, o site não faz nenhuma requisição de rede: CSP com `connect-src 'none'`, sem fontes, imagens ou scripts externos | Conferência manual da aba Rede; auditoria da CSP e dos cabeçalhos |
| RNF03 | Sem telemetria, analytics, cookies ou armazenamento remoto | Revisão de dependências e de código |
| RNF04 | O app só escreve em `.claude/settings.local.json`, `agent-vision/` e, pela edição de instruções (RF33, ADR-021), no `.claude/agents/<nome>.md` aberto, sempre depois de confirmação explícita do usuário. Nas instruções, a confirmação é o clique em *Salvar* ou `Ctrl+S`, sem diálogo; a quebra de linha original (CRLF ou LF) é preservada | Teste do adaptador de arquivos com lista de caminhos permitidos |
| RNF05 | Dependências com versão fixa (lockfile) e auditoria automática no CI | CI falha com vulnerabilidade alta ou crítica |
| RNF31 | O app guarda o acesso somente à pasta `agent-vision/`; a raiz do projeto é pedida só para configurar e remover | Teste de recusa de outra pasta e de caminho com `..` ou absoluto |

### 5.2 Desempenho
| ID | Requisito | Meta |
|---|---|---|
| RNF06 | Tempo do coletor por evento | p95 < 150 ms sem cálculo de tokens; < 1 s com cálculo (transcript de até 20 MB) |
| RNF07 | Atraso entre o evento e a tela | ≤ 3 s (p95) com a aba visível. Exceção: sessão inativa que volta a escrever pode levar até 10 s |
| RNF08 | Abrir um projeto com 500 sessões no histórico | Primeira tela em < 2 s com cache; < 6 s sem cache |
| RNF09 | Leitura incremental | Relê só os bytes novos de cada arquivo; pausa a leitura com a aba oculta |
| RNF10 | Interface responsiva | Nenhuma tarefa > 50 ms no thread principal durante a leitura (processamento em Web Worker) |

### 5.3 Confiabilidade
| ID | Requisito |
|---|---|
| RNF11 | O coletor nunca interrompe nem atrasa o Claude Code além do RNF06: sai sempre com código 0, não escreve na saída padrão, tem timeout de 5 s e registra falhas em `agent-vision/collector-errors.log` (limitado a 1 MB) |
| RNF12 | O leitor tolera linha incompleta, linha inválida, evento duplicado (mesmo `id`) e eventos fora de ordem |
| RNF13 | Instalar duas vezes não duplica hooks; desinstalar não altera hooks de terceiros |
| RNF14 | Antes de alterar um `settings.local.json` existente, o app grava `agent-vision/settings.local.json.bak` e a apaga depois de conferir a gravação; se o arquivo mudou entre a prévia e a confirmação, nada é gravado |
| RNF15 | Os eventos no projeto são a fonte de verdade. Apagar os dados do navegador só perde a lista de projetos, preferências e cache, nunca o histórico |

### 5.4 Compatibilidade
| ID | Requisito |
|---|---|
| RNF16 | Navegador: Chrome e Edge desktop, duas últimas versões estáveis |
| RNF17 | Sistemas: Windows 10+ e Linux (macOS fora do MVP) |
| RNF18 | Coletor: Node.js 18+ (já exigido pelo Claude Code) e versão mínima do Claude Code documentada na instalação |

### 5.5 Usabilidade e acessibilidade
| ID | Requisito |
|---|---|
| RNF19 | Interface em português do Brasil, com textos centralizados num único módulo |
| RNF20 | WCAG 2.2 nível AA: contraste, navegação completa por teclado, foco visível, leitor de tela nos estados principais |
| RNF21 | Estados (ativo, concluído, sem sinal) nunca dependem só de cor: sempre ícone e texto |
| RNF22 | Largura mínima de 1280 px; modo apresentação pensado para 1920 px |
| RNF30 | A cena é decorativa para leitores de tela: tudo que ela mostra existe também em DOM acessível; com `prefers-reduced-motion`, caminhadas viram mudança direta de posição |

### 5.6 Manutenibilidade
| ID | Requisito |
|---|---|
| RNF23 | TypeScript em modo `strict`, ESLint e Prettier obrigatórios no CI |
| RNF24 | Cobertura de testes: domínio ≥ 90% de linhas; projeção de sessões com 100% dos ramos |
| RNF25 | Domínio sem dependência de React, navegador ou sistema de arquivos (ADR-006) |
| RNF26 | Contrato de eventos versionado; mudança incompatível exige nova versão maior (ADR-004) |
| RNF27 | A origem dos eventos fica isolada num adaptador, para incluir outras ferramentas sem mudar o domínio |

### 5.7 Implantação
| ID | Requisito |
|---|---|
| RNF28 | Build estático único (HTML, JS, CSS), publicável em qualquer hospedagem estática com HTTPS |
| RNF29 | Deploy na Vercel somente depois do MVP completo e aprovado pelo usuário, executado manualmente por ele (plano §9, ADR-015). Nenhum deploy automático, nem de prévia |

## 6. Regras de negócio

| ID | Regra |
|---|---|
| **RN-01** Sessão | Uma execução é uma **sessão** do Claude Code (`session_id`). Uma sessão pode ter vários pedidos; histórico, linha do tempo e totais são agrupados por sessão |
| **RN-02** Fim de sessão | A sessão termina com o evento `session_end`. Sem ele, passa a "inativa" depois de 30 minutos sem eventos e sem chamadas ativas. O evento `turn_stop` **não** encerra a sessão, porque agentes em segundo plano podem terminar depois dele |
| **RN-03** Pedido do usuário | Conta como pedido todo `request` com `auto: false`. Pedidos gerados pelo próprio Claude Code (ex.: aviso de fim de agente em segundo plano) são gravados com `auto: true`, aparecem discretos na sequência e não entram na contagem de pedidos |
| **RN-04** Chamada válida | Uma chamada só existe se houver `agent_start` com tipo de agente preenchido. `agent_stop` sem início correspondente é descartado (agentes internos do Claude Code) |
| **RN-05** Sem sinal | Chamada com `agent_start` e sem `agent_stop` fica "sem sinal" quando a sessão fica inativa ou quando passam 15 minutos sem nenhum evento da sessão. Se o término chegar depois, o estado volta a "concluída". O limite é configurável. Chamada aberta em sessão encerrada (`session_end`) fica "sem sinal" na hora, e a chamada aberta anterior a um `session_end` continua "sem sinal" mesmo que a sessão reabra |
| **RN-06** Orquestrador | A sessão principal aparece com o nome de exibição definido pelo usuário para o projeto (RF09), salvo no navegador; sem definição, "Orquestrador" |
| **RN-07** Campos permitidos | O coletor grava apenas: versão, id do evento, horário, origem, sessão, tipo do evento, id e tipo do agente, id do chamador, descrição curta da chamada (até 200 caracteres), modelo, tokens, marca `tokensPending` (cálculo não concluído), id do pedido, id da chamada de ferramenta, marca `auto`, motivo de início/fim de sessão e versão do coletor. Todo o resto é descartado antes de gravar |
| **RN-08** Tokens | Tokens de uma chamada = soma do uso das mensagens do transcript do agente, contando cada mensagem (`message.id`) uma vez. Tokens do orquestrador = mesmo cálculo no transcript principal, sem os subagentes. Entrada, saída, leitura e escrita de cache aparecem separadas |
| **RN-09** Instalação | O app só **acrescenta** entradas de hook, identificadas pelo caminho `${CLAUDE_PROJECT_DIR}/agent-vision/collector.mjs`, e a regra `Edit(/agent-vision/**)` em `permissions.deny`. Nunca altera nem remove entradas de terceiros. Desinstalar remove só as entradas identificadas e a regra |
| **RN-10** Versionamento | Os agentes são do repositório. `agent-vision/` é local: o `.gitignore` dela (`*`) ignora tudo, inclusive o `collector.mjs`. O `settings.local.json` deve ficar fora do git |
| **RN-11** Compatibilidade de eventos | Eventos de versão maior desconhecida são ignorados e contados no diagnóstico; o app avisa que precisa ser atualizado |
| **RN-12** Agente inválido | Agente sem `name` no frontmatter usa o nome do arquivo. Frontmatter que não pode ser lido marca o agente como inválido, mas ele continua listado |
| **RN-13** Retenção | O histórico fica até o usuário apagá-lo. O app nunca apaga eventos sozinho |
| **RN-14** Acesso restrito | Fora da configuração e da remoção, o app só acessa `agent-vision/`. O app só escreve em `.claude/settings.local.json`, em `agent-vision/` e no arquivo de agente que o usuário salva (RNF04). O coletor só escreve em `agent-vision/`. A leitura do transcript pelo coletor, para somar tokens, é a única exceção, autorizada pelo usuário: só o caminho recebido do hook, sob `~/.claude/projects/`, sem gravar conteúdo (ADR-017) |

## 7. Restrições
- Sem backend: o app é um site estático e todo o processamento acontece no navegador (ADR-001).
- O navegador não pode ler `~/.claude/projects` (pasta do sistema bloqueada pelo Chrome); por isso a coleta é feita por hooks no projeto (ADR-002).
- Só navegadores com File System Access API (ADR-003).
- Só sessões iniciadas depois da instalação do monitoramento são registradas.

## 8. Premissas a confirmar
| ID | Premissa | Como confirmar |
|---|---|---|
| P-01 | Os hooks recebem `session_id`, `agent_id`, `agent_type`, `transcript_path` e `agent_transcript_path` | Spike da Fase 0 |
| P-02 | Subagente chamando subagente gera eventos com o chamador identificável | Spike da Fase 0 |
| P-03 | O transcript do agente está completo no instante do `SubagentStop` | Spike da Fase 0 |
| P-04 | Hooks rodam em pasta ainda não marcada como confiável, ou o app precisa orientar o usuário | Spike da Fase 0 |
| P-05 | É possível reconhecer pedido automático sem gravar o texto do prompt | Spike da Fase 0 |
| P-06 | O comando do hook funciona igual em Windows e Linux | Spike da Fase 0 nos dois sistemas |
