---
name: close-phase
description: Use ao terminar uma fase do plano.
---

# Fechar fase

1. Ler a fase no plano §3: histórias, entregas e critérios de saída.
2. Conferir cada critério com evidência (comando e resultado, arquivo ou medição). Sem evidência, o critério fica `NÃO VALIDADO`.
3. Pedir ao `code-reviewer-agent` a verificação completa P1 a P8 de `TEAM.md`.
4. Conferir RNFs medidos que a fase exige (RNF06 a RNF10).
5. Atualizar o plano: linha "Estado em AAAA-MM-DD", rastreabilidade §4, riscos §5 e questões §7.
6. Apresentar ao usuário e passar pelas 3 aprovações.

## Saída
| Critério | Evidência | Status |
|---|---|---|

Fase com pendência não é marcada como concluída. Nenhum deploy: a publicação é do usuário, só depois do MVP aprovado (plano §9).
