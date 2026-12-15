# Tela Resumo

Prancha: `docs/design/reference/Resumo.dc.html` (1440×900).

1. Cabeçalho `Resumo do time` + select de período à direita (largura 1376).
2. Quatro KPIs de 335×120, gap 12: rótulo 13 `--text-muted`, número mono 28/700, legenda 12.
3. Dois blocos de barras de 680×312, gap 16: **chamadas por agente** e **tokens por agente**.
   Cada linha tem 40: avatar 20 + nome (170 de largura), barra de 16 de altura na cor do agente
   (raio 0 4 4 0, largura proporcional ao maior valor) e o valor em mono 12.
   Quem tem zero não ganha barra: ◌ + `nunca chamado` em `--state-never`.
4. Bloco "Nunca chamados" de 1376×204: cena pequena do robô empoeirado na copa (escala 3×),
   badge, nome na cor do agente e o texto explicando há quanto tempo está no time.

Nada de gráfico de pizza, nada de biblioteca de gráficos: barras em DOM ou SVG próprio (ADR-011).
