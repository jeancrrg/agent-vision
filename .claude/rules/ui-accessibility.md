---
paths:
  - "src/ui/**"
---

# Interface e acessibilidade

Referências: skill `design-system`, `design-system.md`, `docs/design/` (pranchas, `componentes.md`, `telas/`, `cena.md`, `robos.md`), `src/ui/tokens/`, ADR-011, ADR-016.

## Design system
- Cores, espaços (escala de 4 px), raios, tipografia, sombras, z-index e durações só por `var(--token)` de `src/ui/tokens/tokens.css`; `npm run design:check` sem erro.
- **Tema claro é o padrão**; escuro opcional por `data-theme`. Todo componente funciona nos dois.
- Reusar `ui/kit/` antes de criar componente.
- Arte só a exportada em `src/ui/assets/pixel/`; não redesenhar.
- Cor e robô do agente seguem `src/ui/tokens/agents.ts` (FNV-1a, sem cor repetida no time, escolha do usuário vence), iguais em todas as telas.

## Acessibilidade (RNF20, RNF21, RNF30)
- WCAG 2.2 AA: contraste 4,5:1 em texto, 3:1 em borda forte e foco (`colors.test.ts`).
- Tudo por teclado, foco visível, foco movido para o conteúdo na troca de rota.
- Estado nunca só por cor: ícone e texto (▶ ativo, ✓ concluído, ⚠ sem sinal, ⏸ aguardando, ◌ nunca chamado).
- Canvas com `aria-hidden`; os painéis em DOM são a fonte, com `aria-live` no início e fim de chamada.
- `prefers-reduced-motion`: sem caminhada, mudança direta de posição.

## Texto e layout
- Textos só no módulo pt-BR (RNF19).
- Largura mínima de 1280 px; apresentação em 1920 px (RNF22).
- Toda tela trata os estados de `docs/design/telas/estados.md`: vazio, erro, carregando, permissão expirada e dados.
