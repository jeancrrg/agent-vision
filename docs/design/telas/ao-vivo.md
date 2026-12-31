# Tela Ao vivo

Prancha: `docs/design/reference/Main.dc.html` (claro, 1440×900) e `AoVivoEscuro.dc.html` (escuro).
É a tela principal e a única que muda de medida com a largura da janela.

## Grade

```
┌ cabeçalho 52 ─────────────────────────────────────────────────────────────┐
│ marca · abas (Ao vivo · Time · Resumo) ·············· tema                 │
├ barra de filtros 64 ──────────────────────────────────────────────────────┤
│ Projeto ▾  Time ▾  Sessão ▾ ········ ativos · chamadas · tokens · sem sinal│
├──────────────┬──────────────────────────────────────┬─────────────────────┤
│ barra lateral│            CENA (palco)              │ painel de chamadas  │
│ 248          │                                      │ 332                 │
│ (232 < 1400) │   cena 550×350 em escala inteira,    │ abas Árvore ·       │
│              │   centralizada no palco              │ Sequência           │
│ grupos:      │                                      │                     │
│ ativos       ├──────────────────────────────────────┤ + popover do agente │
│ aguardando   │ feed de atividade 148 (124 < 850)    │                     │
│ sem sinal    │                                      │                     │
│ concluídos   │                                      │                     │
│ nunca cham.  │                                      │                     │
└──────────────┴──────────────────────────────────────┴─────────────────────┘
```

| Faixa de largura | Barra lateral | Painel direito | Feed | Zoom da cena |
|---|---|---|---|---|
| 1280 a 1399 px (mínimo, RNF22) | 232 | 312 | 124 · 3 linhas | 125% |
| 1400 px ou mais | 248 | 332 | 148 · 4 linhas | 150% |

Cabeçalho 52 e barra de filtros 64 não mudam. A cena é sempre escala **inteira ou meia**
(2×, 1,5×, 1,25×, 1×), escolhida como a maior que couber no palco, e fica centralizada.
Nunca esticar, nunca interpolar: `image-rendering: pixelated`.

## Barra lateral
Itens de 216×48 agrupados por estado, nesta ordem: **Ativos, Aguardando, Sem sinal, Concluídos,
Nunca chamados**. Cada grupo tem rótulo em caixa alta 11px com a contagem (`Ativos · 3`) e 16 de
respiro acima. Padding do painel 8; gap entre itens 4 (2 em janela baixa).

## Painel de chamadas
Abas **Árvore** e **Sequência** sobre o mesmo pedido, com seleção sincronizada: item da barra lateral
↔ nó da árvore ↔ linha da sequência. Selecionar o robô na cena está planejado, ainda não entregue.
Cabeçalho do bloco: `Pedido 1 · 14:02` + tag
com o nº de chamadas. A árvore mostra, embaixo e separado por borda, o grupo "Ainda não chamados".

## Feed
Cabeçalho de 28 (`Atividade` + botão *Recolher*) e as linhas de 28. Mais recente em cima.

## Sobreposições
- **Popover do agente** ancorado ao item clicado. Ancorar ao robô está planejado, ainda não entregue.
- **Toast "ding!"** no canto inferior esquerdo do palco, 12 de margem.
- Nada de zoom manual, botão de expandir ou modo apresentação nesta barra — foram removidos.

## Acessibilidade
A cena é `aria-hidden`: quem lê tela usa a barra lateral, a árvore e o feed, que são o espelho em DOM
de tudo que acontece no escritório. Início e fim de chamada vão para uma região `aria-live="polite"`.
Com `prefers-reduced-motion`, o robô salta direto ao lugar, sem caminhada. A cena não tem botão de
pausa. Detalhes em [Animação dos robôs](../cena.md#animação-dos-robôs).
