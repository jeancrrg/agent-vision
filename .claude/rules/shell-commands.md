# Comandos de shell

Vale para todo agente com Bash.

- Destino de escrita em caminho literal, sem variável: `> C:/pasta/saida.txt`, não `> $DIR/saida.txt`. Vale para redirecionamento, `rm`, `mv`, `cp`, `tee`, `touch` e `sed -i`. A trava não resolve variável e pede aprovação do usuário a cada comando.
- Verificações rodam sozinhas, uma por chamada e sem encadear: `npm run lint`, `npm run typecheck`. Só nessa forma elas casam com a lista `permissions.allow` de `.claude/settings.json`.
