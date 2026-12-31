# A cena: o escritório em pixel art

Prancha: `docs/design/reference/Cena.dc.html` (todos os pedaços, dia e noite) e
`Main.dc.html` (a cena montada dentro da tela).

O mapa lógico é **550×350** px de arte, desenhado uma única vez e mostrado em escala inteira ou meia
(2×, 1,5×, 1,25×, 1×). Toda a geometria abaixo é em px de arte, não em px de tela.

## Geometria (fonte: a planta aprovada)

```
borda da parede        BORDER = 4
parede de fundo        WALLH  = 30
baia                   86 × 84        corredor entre baias  GAP = 20
colunas das baias      x = 14, 120, 226
fileiras das baias     y = 46, 146, 246
corredor horizontal    16 no topo, entre as fileiras e embaixo  (GAPY)
divisória de vidro     x = 322, espessura 8   →  área de trabalho de 4 a 322
salas da direita       x de 330 a 546 (216 de largura)
divisória horizontal   y = 184, espessura 8   →  duas salas de 154
vão de passagem        40 de largura, sempre do mesmo tamanho
centro das salas       x = 438
```

Três áreas, e só três:

1. **Área de trabalho** (esquerda) — 9 baias em 3×3, uma por agente. Mesa, cadeira e monitor iguais
   em todas. O monitor mostra linhas na cor do agente só com ele sentado na baia. Há corredor em
   cima, entre as fileiras e embaixo. O robô anda pelos corredores entre as fileiras e pelo de baixo,
   não pelo do topo, e entra na baia por baixo.
2. **Sala de reunião** (direita, em cima) — mesa do orquestrador no centro, cadeiras de visita,
   quadro de pedidos na parede, impressora no canto superior esquerdo, armário no direito,
   vasos altos nos cantos de baixo. É onde o robô chamado senta para receber a tarefa.
3. **Sala de descanso** (direita, embaixo) — TV, rack e sofá no canto superior direito; planta no
   superior esquerdo, com o bebedouro mais à direita, junto à parede de cima; nicho de carga (robôs
   sem sinal) embaixo, à esquerda; pia e geladeira no inferior direito. O meio é piso de madeira.

Parede de fundo, da esquerda para a direita: janela, relógio, porta centralizada na área de
trabalho, relógio, janela; na sala de reunião, janela, quadro de pedidos, janela.

## Tokens da cena

Valores em `src/ui/tokens/tokens.css` e, para o canvas, em `src/ui/tokens/tokens.ts`.

| Token | Uso | Claro | Escuro |
|---|---|---|---|
| `--scene-bg` | fundo em volta do mapa | `#E7EBF3` | `#0E1626` |
| `--scene-wall` | parede da cena | `#97A2B8` | `#97A2B8` |
| `--scene-shade` | véu sobre a cena | `transparent` | `rgb(14 22 38 / 45%)` |
| `--scene-label` | fundo das etiquetas na cena | `rgb(13 20 36 / 86%)` | `rgb(13 20 36 / 86%)` |

## Eventos → cena

| Evento | O que acontece |
|---|---|
| `session_start` | a cena acende com o orquestrador já sentado na cabeceira |
| `agent_start` | o robô sai do descanso, passa pela mesa do orquestrador e vai trabalhar na baia (ver [Animação dos robôs](#animação-dos-robôs)) |
| `agent_stop` | o robô volta ao descanso, depois de pelo menos 3 s sentado na baia |
| sem sinal | o robô vai direto, sem caminhar, para o nicho de carga, desligado (paleta cinza, visor apagado) |
| `turn_stop` | nada muda na cena; a sessão **não** encerra |
| `session_end` | a cena fica vazia e escurecida na hora |

## Animação dos robôs

**Chamada nova, ou agente retomado, com a tela aberta:**

1. O robô sai do descanso.
2. Senta por 2 s em uma das 2 cadeiras de visitante da mesa do orquestrador, a esquerda primeiro.
   Com as duas ocupadas, espera em fila, em pé e de costas, por ordem de chamada.
3. Vai à baia pelos corredores e entra por baixo.
4. Senta por no mínimo 3 s.
5. Volta ao descanso quando o agente termina.

- Chamado de novo durante a volta, o robô chega ao descanso antes de sair outra vez.
- Uma chamada nova enquanto ele trabalha não reinicia nada.
- Os painéis mostram o estado real. A animação pode terminar depois.

**Monitores**

- Orquestrador: linhas douradas enquanto houver ao menos um agente sentado nas cadeiras de visitante.
- Baia: linhas na cor do agente só com ele sentado.

**Sem caminhada**

- Ao abrir ou recarregar a tela, todos já aparecem no lugar.
- Sem sinal: o robô vai direto ao nicho. O nicho mostra até 2; os demais contam no "+N".
- Sinal recuperado sem chamada nova: o robô reaparece direto no lugar.
- Sessão encerrada ou inativa: a cena fica vazia na hora.
- Com `prefers-reduced-motion`, o robô salta direto ao lugar. Não há caminhada, fila, cadeira de
  visitante nem linhas no monitor do orquestrador, e as linhas da baia ficam paradas.

**Mais de 9 agentes**

Sem baia livre, quem já está no descanso espera ali, visível. Quem não está na cena conta no "+N".

**Movimento**

- 80 px de arte por segundo.
- O quadro alterna a cada 150 ms entre neutro e passo.
- Rotas fixas, só horizontais e verticais. Não há busca de caminho.
- A etiqueta de nome acompanha o robô.
- Não há botão de pausa, por decisão do usuário. Por isso a cena não atende à WCAG 2.2.2.

## Planejado, ainda não entregue

Intenção de design que o app ainda não tem:

- O orquestrador entra andando no `session_start`.
- Post-it novo no quadro de pedidos a cada `request` (cinza quando `auto: true`).
- Balão com a tarefa e folha entregue na mesa; na volta, a folha com os tokens e ✓ sobre o robô.
- Linha tracejada na cor do agente enquanto a chamada dura.
- Etiqueta com ícone, texto e cronômetro (hoje ela mostra só o nome).
- ⚠ + "sem sinal" sobre o robô desligado.
- Orquestrador em "aguardando" no `turn_stop`.
- Destaque no salto do robô com `prefers-reduced-motion`.
- Atlas PNG local + JSON de frames gerado no build (ver
  [README da arte](../../src/ui/assets/pixel/README.md#atlas)).

## Como implementar (ADR-016 / ADR-011)

- Canvas 2D com `imageSmoothingEnabled = false` e sprites locais, desenhados a partir de SVGs. O
  orquestrador, a cadeira ocupada e os móveis movidos vêm de `src/ui/scene/*.svg`; o resto, de
  `src/ui/assets/pixel/`. Nada de CDN, nada de fonte remota (RNF02).
- O mapa é gerado por dados: agentes trabalhando → baias ocupadas. A planta de 9 é o caso cheio.
- As rotas estão em `src/ui/scene/office-routes.ts` e as etapas de cada robô em
  `src/ui/scene/office-crew.ts`.
- `requestAnimationFrame` só é pedido enquanto há algo a mover. Com a aba oculta os robôs param
  (RNF09), e um intervalo longo entre quadros vale no máximo 100 ms.
- A cena só lê a projeção do store. Nenhuma regra de negócio dentro dela.
- `aria-hidden="true"` no canvas: o espelho acessível são os painéis em DOM.
- **Não redesenhe a arte.** Os desenhos aprovados estão nas pranchas e em `assets/pixel/`; os três
  SVGs de `src/ui/scene/` completam a cena com o orquestrador, a cadeira ocupada e os móveis movidos.
