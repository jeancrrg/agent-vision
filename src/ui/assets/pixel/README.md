# Arte aprovada

Estes SVGs são a arte do design system, exportada em escala 1×. **Não redesenhe nada aqui.**
Para mudar a arte, mude o design system e exporte de novo.

| Arquivo | O que é |
|---|---|
| `cena-dia.svg` | o escritório inteiro, 550×350, luzes acesas |
| `cena-noite.svg` | o mesmo mapa com a sessão encerrada (monitores apagados) |
| `robo-variacoes.svg` | as 12 variações de robô, de frente, em faixas de 24 |
| `robo-poses.svg` | poses da prancha; o app usa só a sentada (de costas) e a desligada |
| `robo-andando.svg` | caminhada, 192×32: 8 faixas de 24 (baixo, cima, esquerda, direita; neutro e passo) |
| `cabecas.svg` | os 12 bustos de 20×20 usados como avatar |

`robo-andando.svg` é gerado a partir de `docs/design/reference/Cena.dc.html`. Não o edite à mão. Para
gerar de novo, na raiz do projeto:

```sh
node scripts/export-walk-frames.mjs
```

Nele, cada `fill` é uma letra que o app troca pela cor. Na caminhada, o app completa o quadro com a
variação do agente: a antena em todas as direções, o peito de frente e de lado, a cabeça só de frente.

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
Planejado, ainda não entregue: um atlas PNG local + JSON de frames gerado a partir destes SVGs no
build. Hoje o app desenha os sprites do canvas direto dos SVGs, ao rodar. Nos dois casos, nada de
recurso externo em runtime (RNF02/ADR-001) e `imageSmoothingEnabled = false`.
