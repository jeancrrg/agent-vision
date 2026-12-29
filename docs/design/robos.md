# Robôs

Prancha: `docs/design/reference/Cena.dc.html`, blocos "Robô", "Cabeça" e "Logotipo".

| Uso | Tamanho da arte | Onde |
|---|---|---|
| corpo inteiro | 20 × 32 | só dentro da cena |
| orquestrador | 22 × 36 (dourado, coroa) | só dentro da cena |
| busto (cabeça) | 20 × 20 | toda a interface: barra lateral, cartões, feed, árvore, popover, toast |
| marca | robô 8 × 8 | logotipo do agent-vision, ao lado do nome em fonte pixel |

Na interface o robô **nunca** aparece de corpo inteiro — só a cabeça, em 20, 40 ou 60 px
(escala 1×, 2× e 3× do busto). Escala inteira sempre; meia escala só a cena usa.

## Identidade
- 12 variações de cabeça, visor e antena × 12 cores de agente.
- Cor e variação saem do nome (`src/ui/tokens/agents.ts`): FNV-1a do nome → cor,
  FNV-1a de `nome + "#robo"` → variação. A escolha manual do time na aba Time vence o hash,
  e colisão de cor dentro do mesmo time anda para a próxima cor livre.
- Orquestrador fica fora da paleta: dourado (`--orchestrator`), maior, com coroa.

## Tokens do robô
Partes de cor fixa, iguais nos dois temas e em todas as cores de agente
(`src/ui/tokens/tokens.css` e `src/ui/tokens/tokens.ts`).

| Token | Parte | Valor |
|---|---|---|
| `--robot-visor` | visor | `#0C1120` |
| `--robot-mouth` | boca | `#4B5468` |
| `--robot-neck` | pescoço | `#B3BDD0` |
| `--robot-metal` | metal de antena e laterais | `#7C8599` |
| `--robot-waist` | cintura | `#19202F` |

## Poses
`parado` (visor pisca), `andando` (4 direções × 2 passos), `sentado digitando`, `comemorando`,
`desligado` (sem sinal: paleta cinza, visor escuro). A paleta de cada robô é derivada da cor base:
sombra, base, luz e visor saem de uma mistura fixa — está em `assets/pixel/README.md`.
