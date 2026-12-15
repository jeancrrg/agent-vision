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
   em todas. O monitor acende na cor do agente quando ele está ativo e fica apagado na sessão
   encerrada. Corredor em cima, no meio e embaixo: é por onde o robô anda até a porta.
2. **Sala de reunião** (direita, em cima) — mesa do orquestrador no centro, cadeiras de visita,
   quadro de pedidos na parede, impressora no canto superior esquerdo, armário no direito,
   vasos altos nos cantos de baixo. É onde o robô chamado senta para receber a tarefa.
3. **Sala de descanso** (direita, embaixo) — TV, rack e sofá no canto superior direito; planta e
   bebedouro no superior esquerdo; tapete marrom no meio; nicho de carga (robôs sem sinal) no canto
   inferior esquerdo; pia e geladeira no inferior direito.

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
| `session_start` | luzes acendem, orquestrador entra e senta na cabeceira |
| `request` | post-it novo no quadro de pedidos (cinza quando `auto: true`) |
| `agent_start` | o robô anda da baia ou da copa até a mesa de reunião, senta, recebe a folha e volta à baia; linha tracejada na cor do agente enquanto a chamada dura; etiqueta com ícone + texto + cronômetro |
| `agent_stop` | a folha volta com os tokens, ✓ sobre o robô, e ele volta à copa depois de alguns segundos |
| sem sinal | o robô desliga (paleta cinza, visor apagado), ⚠ + "sem sinal" |
| `turn_stop` | orquestrador em "aguardando" — a sessão **não** encerra |
| `session_end` | luzes apagam, robôs voltam à copa |

## Como implementar (ADR-016 / ADR-011)

- Canvas 2D com `imageSmoothingEnabled = false`, atlas de sprites local + JSON de frames.
  Nada de CDN, nada de fonte remota (RNF02).
- O mapa é gerado por dados: nº de agentes → nº de baias ocupadas. A planta de 9 é o caso cheio.
- Caminhada em BFS na grade; `prefers-reduced-motion` troca o caminho por um salto com destaque.
- `requestAnimationFrame` pausa com a aba oculta (RNF09).
- A cena só lê a projeção do store. Nenhuma regra de negócio dentro dela.
- `aria-hidden="true"` no canvas: o espelho acessível são os painéis em DOM.
- **Não redesenhe a arte.** Os desenhos aprovados estão nas pranchas e em `assets/pixel/`.
