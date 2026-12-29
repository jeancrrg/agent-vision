# Tela Time

Prancha: `docs/design/reference/Time.dc.html` (1440×900).

Duas colunas, gap 24, alinhadas ao topo: lista 936 + painel de detalhe 400.

## Coluna da esquerda
1. Cabeçalho: `Time` (24/700) + contagem `6 agentes válidos · 1 inválido` em 13 `--text-muted`.
   **Não existe busca nesta tela.**
2. Faixa do orquestrador: 936×118, borda `--orchestrator`, cabeça dourada 80, nome 18/700,
   descrição, `modelo opus · todas as ferramentas`, badge de estado à direita.
3. Grade de cartões de agente 304×176, gap 12, que quebra sozinha em 3 colunas.
   O agente selecionado usa o estado "ativo" do cartão (borda `--accent` + glow).
4. Último cartão: agente inválido (borda `--state-no-signal`, motivo e *Copiar caminho*).

## Painel de detalhe (400×800)
Padding 20, gap 14, na ordem:

1. Cabeça 80 + nome 18/700 + badge `Ativo · 02:13`.
2. Descrição do agente (a do `description:` do arquivo).
3. Tags: modelo e cada ferramenta.
4. Divisória.
5. **Cor do agente** — título + nome da cor e token (`azul · a6`) à direita, a grade de 12 cores
   e a nota de alcance. Ver "Seletor de cor do agente" em `componentes.md`.
6. Divisória.
7. **Instruções** — campo de 360×256 com o markdown do arquivo e rodapé de leitura/edição.

A cor muda só no app (por projeto). As instruções gravam em `.claude/agents/<nome>.md` e só com clique.
