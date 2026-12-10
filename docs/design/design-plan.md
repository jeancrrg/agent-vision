# Plano de design: escritório virtual pixel art do agent-vision

## Context
O agent-vision mostra o time de agentes do Claude Code e as sessões ao vivo (US-14 árvore, US-15 sequência, US-16 tokens, US-17 sem sinal). Hoje só existem requisitos e ADRs; não há design visual. Objetivo: definir o design completo da aplicação como um **escritório virtual em pixel art** (top-down 3/4) onde **robôs** representam os agentes, com foco em **mostrar quando o orquestrador chamou outros agentes**.

Fluxo de trabalho definido pelo usuário: **o design system completo será criado no Claude Design antes de qualquer código**. Este plano é a fonte do briefing para isso (seção 10 = briefing pronto para colar).

Decisões já tomadas com o usuário:
- Perspectiva **top-down 3/4** (grade ortogonal).
- Escritório é a **cena central da aba Ao vivo**, com painéis de **árvore/sequência sincronizados**.
- **Tema claro** padrão, tema escuro opcional (decisão de 2026-12-10).
- Ideias de delegação A–H (seção 3) aprovadas como direção.

Restrições obrigatórias (de `docs/refinements/requirements.md` e ADRs):
- RNF02/ADR-001: zero recursos externos → sprites, tileset, ícones e fontes **empacotados localmente** no build (nada de Google Fonts/CDN no app final).
- RNF20/RNF21: WCAG 2.2 AA; estado **nunca só por cor** (sempre ícone + texto). Cena canvas precisa de espelho acessível em DOM.
- RNF22: largura mínima 1280 px; modo apresentação desenhado para 1920 px (RF27).
- RNF19: interface em pt-BR, textos centralizados num módulo.
- ADR-011: tokens CSS próprios (escala 4 px), kit próprio `ui/kit/`, árvore/Gantt/gráficos em SVG próprio, cor + ícone do agente **determinísticos pelo nome**.
- ADR-007: React 19 + CSS Modules + variáveis CSS (sem Tailwind, sem lib de componentes).
- Referências são **inspiração**: sprites, tiles e robôs devem ser **originais** (não copiar arte de pixel-agents, Habblaud, agent-board).

## 1. O que aproveitar de cada referência (`docs/design/references/`)
| Referência | Aproveitar |
|---|---|
| `pixel-agents.png` | Escala dos tiles, piso de madeira, mesa + computador por agente, balão "Idle" sobre a cabeça, barra de progresso acima do personagem, mesa de reunião com cadeiras, avatares empilhados na lateral com ponto de status |
| `habblaud.png` | Layout da app: header com contadores (agentes, trabalhando, subagentes, precisam de você), sidebar "Escritório" com projeto → agentes + ação atual, feed "Atividade" inferior, salas nomeadas (Recepção, Copa, Lounge), etiqueta da tarefa flutuando ("Editando app.json"), toast "ding! fulano chegou", zoom/fit no topo, card "Meu dia" com mini-gráfico |
| `agent-board-office.png` | Zonas Work Area × Break Room (ativo na mesa, ocioso na copa), quadros na parede com métricas, relógio de parede, feed de atividade lateral com timestamps |
| `agent-board-kanban.png` | **Robôs** coloridos como identidade do agente (cabeça com visor, antena, cores variadas), lista de agentes com papel sob o nome, seletor de "look" do robô |
| `agent-studio.png` | Hierarquia gerente → especialistas com badge "Gerente"; cartões do time (aba Time, US-05) |
| `squad-code.png` | Árvore em camadas (Comando / Inteligência / Operadores) com linhas e glow ciano: base do painel de árvore no tema escuro |

## 2. Conceito do escritório (mapa)
Planta top-down; mapa gerado por dados (nº de agentes → nº de baias):
- **Sala de reunião (centro)**: mesa grande; orquestrador fixo na cabeceira. Coração da delegação (seção 3).
- **Baias de trabalho**: uma mesa + monitor por agente (`.claude/agents/*.md`). Monitor aceso/animado quando ativo.
- **Copa/Lounge**: ociosos e nunca chamados ficam aqui (torna visível a lista "ainda não chamados" da US-15).
- **Recepção/porta**: entrada animada quando agente é chamado pela 1ª vez na sessão.
- **Parede de quadros**: quadro de tokens da sessão (US-16), relógio com duração da sessão, quadro "Pedido N".
- **Canto de manutenção (opcional)**: agentes "sem sinal" (US-17), robô desligado com ⚠.

## 3. Ideias para mostrar "orquestrador chamou agente" (núcleo, aprovadas)
MVP: **A + B + C**. Incrementos: D → E → G → F → H.

- **A. Mesa de reunião de delegação** — orquestrador na cabeceira. No `agent_start` o robô chamado **anda da baia/copa até a mesa**, senta, recebe a "folha de tarefa" (balão com descrição ≤200 chars) e volta à baia para executar. Cadeiras = slots das chamadas do pedido atual; chamadas paralelas = vários robôs sentam juntos.
- **B. Linha de delegação** — linha tracejada animada (cor do agente) do chamador até o agente enquanto a chamada dura; fade ao concluir. Subagente chamando subagente (P-02) = linha saindo do agente chamador → a árvore aparece no próprio mapa.
- **C. Balões e etiquetas** — balão no orquestrador ("→ backend-engineer: implementar endpoint X"); etiqueta sobre o agente com ícone + texto + cronômetro (▶ 02:13 · ✓ 4m12s · ⚠ sem sinal).
- **D. Quadro de pedidos** — whiteboard na sala de reunião: "Pedido 1, 14:02" com post-its numerados por chamada; marcas "em paralelo" e "2ª chamada" (espelha US-15).
- **E. Folha ida/volta** — papel voa do orquestrador ao agente no start e volta no stop com os tokens escritos (US-16).
- **F. Telefone/ramal** — telefone tocando na baia (alternativa leve a A em mapas grandes).
- **G. Holofote** — escurece a sala e destaca orquestrador + recém-chamado por 1–2 s (desligável; respeita `prefers-reduced-motion`).
- **H. Replay** — no Histórico (US-18), reproduzir a sessão com barra de tempo, 1×/4×/16×.

Mapeamento eventos → cena:
| Evento | Cena |
|---|---|
| `session_start` | luzes acendem, orquestrador entra e senta na cabeceira |
| `request` (auto:false) | post-it novo no quadro "Pedido N"; balão "!" no orquestrador |
| `request` (auto:true) | post-it cinza discreto "automático" |
| `agent_start` | robô caminha até a mesa (A), linha (B), balão de tarefa (C) |
| `agent_stop` | folha volta com tokens (E), robô ✓, volta à copa após alguns segundos |
| sem sinal (RN-05) | robô desliga, ícone ⚠ + texto "sem sinal" |
| `turn_stop` | orquestrador "aguardando" (não encerra sessão: RN-02) |
| `session_end` / inativa | luzes apagam, robôs voltam à copa |

## 4. Robôs (identidade dos agentes)
- Sprite base original 16×16 ou 24×24, escala inteira 2×–4×; cabeça com visor + antena, corpo simples.
- **Gerado do nome (ADR-011)**: hash → cor da paleta de agentes (~12 cores AA), variação de cabeça/visor/antena, ícone de papel no peito.
- Orquestrador: robô maior, antena/coroa dourada, badge "Orquestrador" (nome RF09).
- Animações: idle (visor pisca), andar (4 direções × 2–4 frames), sentado digitando, comemorar (concluído), desligado (sem sinal).
- Mesmo robô como avatar 24/32/48 px em sidebar, cartões, árvore, sequência e histórico.

## 5. Layout da aba Ao vivo (≥1280 px)
```
┌ Header: projeto ▾ · sessão ▾ · contadores (ativos, chamadas, tokens, sem sinal) · zoom/fit · tema · apresentação ┐
├ Sidebar (time + estado)   │          CENA DO ESCRITÓRIO (canvas)          │ Painel direito (abas)   ┤
│ robô · nome · ação atual  │                                                │ Árvore │ Sequência      │
│ grupos: ativos / ociosos /│                                                │ + "ainda não chamados"  │
│ nunca chamados / sem sinal│                                                │                         │
├───────────────────────────┴────── Feed de atividade (colapsável) ─────────┴─────────────────────────┤
```
- Seleção sincronizada: robô ↔ item da sidebar ↔ nó da árvore ↔ linha da sequência.
- Popover do agente: descrição da tarefa, chamador, duração, tokens (entrada/saída/cache leitura/escrita), modelo.
- Toasts estilo "ding!" para início/fim de chamada (desligáveis).

## 6. Demais telas (mesma linguagem)
- **Projetos/Onboarding (E1, E4)**: "prédio" com andares = projetos; escolher pasta = "abrir escritório"; navegador sem suporte (RF04). Instalação do monitoramento: checklist com prévia do diff e confirmação.
- **Time (E2)**: cartões estilo agent-studio (robô, nome, descrição, modelo, ferramentas); orquestrador destacado no topo; agente inválido com faixa ⚠ + motivo (RF08); detalhe com instruções em markdown.
- **Histórico (E6)**: lista de sessões com filtros (período, agente); detalhe com Gantt SVG + árvore + sequência + replay (H).
- **Resumo (RF25)**: barras por agente (chamadas, tokens), mais/menos usados, nunca chamados (robôs "empoeirados" na copa).
- **Apresentação (RF27)**: só cena + quadro de pedidos, fonte grande, sem detalhes técnicos, 1920 px.
- **Diagnóstico (RF28)**: versão do coletor, último evento, linhas descartadas, erros.
- **Estados vazios/erro**: sem projeto, sem sessão ativa ("escritório com luzes apagadas"), permissão de pasta expirada (RF02, reautorizar com 1 clique).

## 7. Design system (ADR-011)
- **Tokens CSS**: cores (tema escuro base ~`#0d1117`, acento ciano estilo squad-code; tema claro equivalente), estados, escala 4 px, raios, sombras/glow, tipografia (sans do sistema/local para UI + fonte pixel local só em rótulos da cena), z-index, durações de animação.
- **Kit `ui/kit/`**: botão, botão-ícone, cartão, badge de estado (ícone+texto), chip/contador, tabela, diálogo, abas, tooltip, popover, toast, select, input, avatar-robô, item de feed, skeleton.
- **Ícones de estado**: ▶ ativo, ✓ concluído, ⚠ sem sinal, ⏸ ocioso/aguardando, ◌ nunca chamado.

## 8. Decisões técnicas de render (para depois do design)
- Cena em **Canvas 2D**, `imageSmoothingEnabled=false`, escala inteira, sprite atlas PNG local + JSON de frames; `requestAnimationFrame` pausado com aba oculta (RNF09).
- Mapa gerado por dados; pathfinding BFS em grade.
- Cena só lê o store Zustand (projeção do domínio); zero regra de negócio na cena.
- Acessibilidade: canvas `aria-hidden`, painéis DOM como fonte acessível, `aria-live` para início/fim de chamada, `prefers-reduced-motion` troca caminhada por teleporte + destaque.

## 9. Entregáveis
1. **Design system no Claude Design** (seção 10): tokens, componentes, telas, robôs, tileset.
2. `docs/design/office-concept.md` — este conceito (mapa, ideias A–H, eventos→cena).
3. `docs/design/tokens.md` — export dos tokens do Claude Design (claro/escuro).
4. `docs/design/robots.md` — regras de geração do robô e folha de sprites.
5. Novo ADR-016 "Escritório pixel art em Canvas" (e nota em ADR-011).

## 10. Briefing essencial para o Claude Design (colar ao criar o design system)

**Produto**: agent-vision — app web local (Chrome/Edge desktop) que mostra, ao vivo, um time de agentes do Claude Code trabalhando num escritório virtual pixel art. Usuário principal: dev que orquestra agentes. Secundário: espectador de demo. Idioma: pt-BR.

**Linguagem visual**
- Híbrido: **UI moderna e limpa** (chrome do app) + **cena pixel art top-down 3/4** (escritório). Pixel art só na cena e nos avatares-robô; o resto é UI flat.
- Tema claro padrão; tema escuro completo equivalente (base quase preta azulada, acento ciano com glow sutil).
- Personagens = **robôs originais** (cabeça com visor, antena), cor e variação derivadas do nome do agente; orquestrador maior e dourado.

**Tokens obrigatórios**
- Cor: `bg`, `surface` (1–3 níveis), `border`, `text` (primário/secundário/mudo), `accent`, `focus`; estados `active`, `done`, `no-signal`, `idle`, `never-called`; **paleta de 12 cores de agente** distintas também em luminosidade, todas com contraste AA sobre surface nos dois temas.
- Espaçamento escala 4 px; raios (sm/md/lg/pill); sombras + glow do acento; z-index; durações/easing (com variante reduced-motion).
- Tipografia: sans para UI (fonte que possa ser empacotada localmente; sem CDN no produto), mono para números/tokens/tempos, fonte pixel para rótulos da cena. Escala inclui tamanhos grandes do modo apresentação.

**Componentes a desenhar (todos estados: default, hover, focus visível, ativo, desabilitado)**
Botão, botão-ícone (com aria-label), cartão, badge de estado (sempre ícone + texto), chip contador, abas, tabela, diálogo de confirmação (com prévia de diff), tooltip, popover do agente, toast "ding!", select de projeto/sessão, input/busca, avatar-robô (24/32/48), item de feed de atividade, item de sequência (numerado, "em paralelo", "2ª chamada", "automático"), nó da árvore de chamadas, barra de Gantt, skeleton, estado vazio.

**Telas a desenhar**
1. Ao vivo (layout da seção 5) — tela principal.
2. Time (cartões + detalhe do agente + agente inválido).
3. Histórico (lista com filtros + detalhe com Gantt/árvore/sequência + replay).
4. Resumo do time.
5. Projetos/onboarding + instalação do monitoramento + navegador sem suporte.
6. Modo apresentação (1920 px).
7. Diagnóstico.
8. Estados vazios e de erro.

**Cena do escritório (assets pixel art)**
- Tileset: piso madeira, piso sala de reunião, piso copa (xadrez), paredes, portas, janelas.
- Mobília: mesa de baia + monitor (apagado/aceso), mesa de reunião grande + cadeiras, sofá, planta, quadro branco com post-its, quadro de tokens, relógio, telefone.
- Overlays: balão de fala, etiqueta de estado (ícone + texto + cronômetro), linha tracejada de delegação, folha voando, holofote.
- Robô: idle, andar (4 direções), sentado digitando, comemorar, desligado; orquestrador.

**Regras não negociáveis**
- WCAG 2.2 AA: contraste 4.5:1 texto, foco visível, tudo navegável por teclado.
- Estado nunca só por cor: ▶ ativo · ✓ concluído · ⚠ sem sinal · ⏸ aguardando · ◌ nunca chamado.
- Largura mínima 1280 px; apresentação 1920 px.
- Nada externo no produto final (fontes, ícones, imagens locais).
- Arte original — referências só como inspiração.
- Delegação visível pelas ideias **A (mesa de reunião) + B (linha) + C (balões/etiquetas)** no mínimo; D (quadro de pedidos) desejável.

## Verificação
- Revisar telas do Claude Design contra US-14..US-17: todo estado com ícone+texto; paralelo visível; sem sinal distinto; tokens por chamada e total.
- Validar contraste AA de toda a paleta (incluindo as 12 cores de agente) nos dois temas.
- Conferir variantes `prefers-reduced-motion` das animações.
- Cenário de teste do protótipo: 1 pedido, 3 chamadas (2 em paralelo), 1 sem sinal, 1 subagente aninhado, 1 pedido automático.
- Após implementação: DevTools sem requisições externas (fontes/sprites locais).
