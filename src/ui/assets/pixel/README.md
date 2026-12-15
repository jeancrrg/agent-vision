# Arte aprovada

Estes SVGs são a arte do design system, exportada em escala 1×. **Não redesenhe nada aqui.**
Para mudar a arte, mude o design system e exporte de novo.

| Arquivo | O que é |
|---|---|
| `cena-dia.svg` | o escritório inteiro, 550×350, luzes acesas |
| `cena-noite.svg` | o mesmo mapa com a sessão encerrada (monitores apagados) |
| `robo-variacoes.svg` | as 12 variações de robô, de frente, em faixas de 24 |
| `robo-poses.svg` | parado, andando (lado e costas), sentado e desligado |
| `cabecas.svg` | os 12 bustos de 20×20 usados como avatar |

## Cores
Os SVGs estão numa cor só. No app, a paleta de cada robô é derivada da cor do agente
(`var(--a1)`…`var(--a12)`), sempre pela mesma mistura:

| Faixa | Como sai da cor base |
|---|---|
| contorno | base misturada 80% com `#070A11` |
| sombra | base misturada 40% com preto |
| base | a própria cor do agente |
| luz | base misturada 30% com branco |
| brilho | base misturada 60% com branco |
| visor aceso | base misturada 84% com branco |
| visor apagado | `#3A414E` |

Robô sem sinal: troque a cor base por `#7C8494` antes de aplicar a mistura.

## Atlas
Para o canvas, gere um atlas PNG local + JSON de frames a partir destes SVGs no build
(RNF02/ADR-001: nada de recurso externo em runtime). Escala inteira apenas,
`imageSmoothingEnabled = false`.
