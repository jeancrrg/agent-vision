---
name: design-system
description: Design system do agent-vision — tokens, kit de componentes, telas, cena em pixel art e robôs. Use SEMPRE antes de criar, alterar, testar ou revisar qualquer interface, componente, CSS, tela, ícone ou arte do app.
---

# Design system do agent-vision

O design está desenhado e aprovado. **Nada de UI se inventa aqui**: tudo já tem medida, estado e cor definidos. O trabalho é transcrever, não redesenhar. Hierarquia de conflitos e pranchas por tela: `.claude/rules/design-system.md`.

## As 8 regras que não se negociam

1. Cor, sombra, raio, fonte, espaçamento, z-index e duração só saem de `var(--token)` de `src/ui/tokens/tokens.css`. Nenhum `#hex`, `rgb()` ou `hsl()` em componente; no canvas, `src/ui/tokens/tokens.ts`.
2. Tema claro é o padrão; o escuro entra com `<html data-theme="dark">`. Todo componente funciona nos dois.
3. Estado de agente **nunca** é só cor: sempre ícone + texto (▶ ativo, ✓ concluído, ⚠ sem sinal, ⏸ aguardando, ◌ nunca chamado). WCAG 2.2 AA, contraste 4,5:1 (RNF20, RNF21).
4. Foco visível em tudo que recebe foco: `outline: 2px solid var(--focus); outline-offset: 2px`. `outline: none` é proibido.
5. Zero recurso externo em runtime: fontes (`src/ui/theme/fonts/`), ícones e sprites empacotados no build (RNF02, ADR-001).
6. Pixel art só na cena e nos avatares. Escala **inteira** (a cena aceita meia), `image-rendering: pixelated`. Na interface o robô aparece só como cabeça (20/40/60 px). Não redesenhar a arte: ela está em `src/ui/assets/pixel/`.
7. Texto da interface em pt-BR, só em `src/ui/texts.ts` (RNF19).
8. Largura mínima 1280 px. Só a tela Ao vivo muda de medida com a janela, e só como na tabela de `docs/design/telas/ao-vivo.md` (RNF22).

## Onde está cada coisa

| Preciso de… | Leia |
|---|---|
| cor, espaço, raio, fonte, z-index, duração | `src/ui/tokens/tokens.css` |
| cor do agente, hash do nome, variação do robô | `src/ui/tokens/agents.ts` |
| medidas e estados de um componente | `docs/design/componentes.md` |
| layout de uma tela | `docs/design/telas/<tela>.md` |
| mapa do escritório, eventos → cena | `docs/design/cena.md` |
| sprites, poses, paleta do robô | `docs/design/robos.md` e `src/ui/assets/pixel/README.md` |
| ver o desenho exato, pixel a pixel | `docs/design/reference/<Prancha>.dc.html` (abrir no navegador só para medir) |

## Como trabalhar

1. Antes do componente, ler a seção dele em `docs/design/componentes.md` e a prancha correspondente. Medir na prancha o que o texto não disser.
2. React 19 + CSS Modules + variáveis CSS, componente em pasta própria (`.claude/rules/component-structure.md`). Sem Tailwind, sem biblioteca de componentes, sem lib de gráficos (ADR-007, ADR-011): árvore, barras e linha do tempo são SVG ou DOM próprios.
3. Rodar `npm run design:check` (ou `node scripts/design-check.mjs --changed`) antes de dar a tarefa por pronta. Erro ali é bloqueio.
4. Se o design não cobrir o caso, **perguntar** ao tech lead em vez de inventar: dizer o que falta e propor a opção mais próxima do que já existe.
5. Dado de prancha é exemplo: caminhos `~/dev/...`, `.agent-vision/...` e nomes de agentes não viram texto fixo.

## Antes de entregar

- [ ] Os cinco estados existem (padrão, hover, foco, ativo, desabilitado) e o foco é visível.
- [ ] Funciona nos dois temas e em 1280 px.
- [ ] Nenhum estado depende só de cor.
- [ ] Teclado dá conta: Tab, setas onde há lista ou árvore, Esc fecha sobreposição e devolve o foco.
- [ ] `prefers-reduced-motion` respeitado.
- [ ] `design:check` limpo.
- [ ] Desvios da prancha listados com o motivo.
