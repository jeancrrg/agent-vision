# Git

## Branch e commit
- Toda branch em `feature/`, formato único: `feature/phase-<fase>-<descricao>` (plano §8.9). `master` é a principal; sem commit direto nela.
- `<fase>`: `0` a `7` ou `5b`. Sem número de história no nome. `<descricao>`: inglês, kebab-case, 1 a 4 palavras, sem preposições.
- Ex.: `feature/phase-3-collector-events`, `feature/phase-7-accessibility-audit`.
- **Uma única branch por fase**, criada a partir da `master` atualizada quando a fase começa e usada por todas as histórias, entregas e correções rápidas dela, cada uma em seu commit; a US vai no commit e no PR. Só se cria outra branch quando a fase muda, ou com pedido do usuário. `<descricao>` nomeia a fase (ex.: `live-view`), não uma história.
- Conferir o nome antes de criar: `^feature/phase-([0-4]|5b?|[67])(-[a-z0-9]+){1,4}$`.
- Conventional Commits, em inglês: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`, `ci:`.
- Commits **só pelo tech lead** e só depois da aprovação do usuário (3ª aprovação na história; aprovação única na correção rápida).
- Antes do commit: `git status` e `git diff` para confirmar que só entra o que foi aprovado.

## Push e PR
- **Nenhum agente faz push na `master`**, nem o tech lead, nem com aprovação; também não faz merge de PR. A `master` só recebe mudança por PR, com o CI verde, e o merge é do usuário. A trava só aceita `git push [-u] origin feature/phase-...`, em comando próprio.
- O CI roda em PR, não no push da `master`.
- **Nunca dar push sem aprovação explícita do usuário.** Na história, a 3ª aprovação autoriza o commit e o push da branch da fase com os commits apresentados nela. Fora disso (correção rápida, commit não apresentado, push posterior), dizer a branch e os commits, perguntar e esperar. Aprovação anterior não vale para o próximo.
- Subagentes nunca fazem commit nem push; usam git só para leitura (`status`, `diff`, `log`).
- PR só quando o usuário pedir. Cita a história, os critérios cobertos e a definição de pronto (plano §8.7).

## Proibido
`push --force`, `reset --hard`, reescrever histórico publicado, pular hooks e versionar `.env`, `.claude/settings.local.json`, `.claude/agent-vision/events/` ou logs.
