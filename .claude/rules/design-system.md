---
paths:
  - "src/ui/**"
  - "docs/design/**"
  - "index.html"
---

# Design system

O design está fechado e aprovado. `docs/design/` é a fonte de toda tela, componente, estado, texto de tela e arte; o código transcreve, não redesenha. Vale para todo o time. Antes de qualquer trabalho de interface, carregar a skill `design-system`.

## Fontes
| Preciso de | Arquivo |
|---|---|
| cor, espaço, raio, fonte, z-index, duração | `src/ui/tokens/tokens.css` (fonte da verdade) |
| tokens em TS (canvas, SVG gerado) | `src/ui/tokens/tokens.ts` |
| cor do agente, hash do nome, variação do robô | `src/ui/tokens/agents.ts` |
| medidas e estados de cada componente | `docs/design/componentes.md` |
| layout de uma tela | `docs/design/telas/<tela>.md` |
| mapa do escritório, evento → cena | `docs/design/cena.md` |
| robôs, poses, paleta | `docs/design/robos.md`, `src/ui/assets/pixel/README.md` |
| desenho exato | `docs/design/reference/<Prancha>.dc.html` |

`src/ui/tokens/` e `src/ui/assets/pixel/` são exportados do design system: não se editam à mão. Mudança de visual volta ao design system, que exporta de novo (`docs/design/README.md`).

## Pranchas
| Prancha | Tela | Rota |
|---|---|---|
| `Main`, `AoVivoEscuro` | Ao vivo (claro, escuro) | `ao-vivo` |
| `Apresentacao` | Modo apresentação, 1920×1080 | `?apresentacao=1` |
| `Time` | Time | `time` |
| `Resumo` | Resumo do time | `resumo` |
| `Projetos` | Projetos | `/` |
| `Instalacao` | Instalar monitoramento | `monitoramento` |
| `Navegador` | Navegador sem suporte | navegador sem suporte |
| `Estados` | Estados vazios e de erro | todas |
| `Fundamentos`, `Cena`, `ComponentesA(Escuro)`, `ComponentesB(Escuro)` | sistema visual | kit e cena |

Tela que não tem prancha não existe no MVP.

## Como ler as pranchas
- São HTML estático com estilo inline. Abrir só para medir; nunca copiar URL, fonte remota, `support.js` ou script para o app (RNF02, RNF03).
- Os dados das pranchas são de exemplo (`loja-web`, `~/dev/...`): não viram texto fixo nem dado inventado.

## Hierarquia quando há conflito
1. Requisito, regra de negócio, ADR, privacidade e acessibilidade prevalecem sobre a prancha. Casos já conhecidos:
	- o app pede a pasta `.claude`, nunca a raiz do projeto (RN-14, ADR-017), mesmo com "pasta raiz" e `~/dev/...` na prancha Projetos;
	- eventos em `.claude/agent-vision/events/<sessão>.jsonl` e coletor em `.claude/agent-vision/`, não `.agent-vision/events.jsonl` nem `.agent-vision/coletor.js` (Estados, Instalação);
	- o diff da instalação mostra os hooks reais do coletor (ADR-002), não só `SubagentStart` e `SubagentStop`.
2. `docs/design/*.md` e `tokens.css` prevalecem sobre a prancha quando divergem (ex.: avatar 20/40/60, não 24/32/48; durações de `tokens.css`, não as da tabela de Fundamentos).
3. Caminhos do repositório prevalecem sobre os do pacote: textos em `src/ui/texts.ts` (não `src/textos/`); arte em `src/ui/assets/pixel/` (não `assets/pixel/`).
4. Caso que o design não cobre: perguntar ao tech lead, que leva ao usuário. Não inventar tela nem estado.
5. O usuário pode pedir mudança em relação à prancha; o pedido vale e é citado na entrega.

## Verificação
- `npm run design:check` (ou `node scripts/design-check.mjs --changed`) sem erro antes de entregar UI.
- Tela comparada com a prancha em 1440×900 e 1280×800, nos dois temas.
- `design-reviewer-agent` revisa toda entrega que toque `src/ui/`, `index.html` ou a cena.
- Todo desvio é listado na entrega, com o motivo.
