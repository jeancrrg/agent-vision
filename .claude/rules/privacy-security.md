# Privacidade e segurança

Regra de todos os agentes. Violação é sempre achado bloqueante.

## Regra principal: só a pasta `.claude`
- Em qualquer projeto monitorado, o app web tem acesso **somente à pasta `.claude`**, escolhida pelo usuário. Outra pasta é recusada; a raiz nunca é pedida.
- Lê `agents/`, `settings.json` e `agent-vision/`; escreve só em `settings.json` e `agent-vision/`, com confirmação, e no arquivo `agents/<nome>.md` que o usuário edita na aba Time, só ao clicar em *Salvar* e sem sobrescrever mudança feita no disco (US-26, ADR-021).
- Todos os arquivos de controle ficam em `.claude/agent-vision/`.
- Nenhum componente nem agente lê, lista ou escreve fora da `.claude` de um projeto monitorado. O desenvolvimento do próprio agent-vision segue os escopos do `TEAM.md`.
- Única exceção, autorizada pelo usuário: o coletor lê o transcript indicado pelo hook, em `~/.claude/projects/`, só para somar tokens (ADR-017). Não criar outra.

## Rede
- Nenhuma requisição, telemetria, analytics, cookie ou recurso externo no app (RNF02, RNF03). Fontes, ícones e imagens são empacotados.
- CSP com `connect-src 'none'`; a fonte da política é `vercel.json`, e o `<meta>` do build deriva dela. Não afrouxar diretiva sem ADR.

## Conteúdo
- Nunca gravar prompt, resposta, código ou entrada de ferramenta (RNF01, RN-07). Lista de permitidos, nunca de proibidos (ADR-010).
- Conteúdo lido de arquivos é exibido como texto; Markdown sanitizado.

## Escrita no projeto do usuário
- Só `.claude/settings.json` e `.claude/agent-vision/`, após prévia e confirmação (RNF04).
- `.claude/agents/<nome>.md` só pela edição de instruções (US-26, ADR-021): grava o texto digitado, só com clique em *Salvar* ou `Ctrl+S`; se o arquivo mudou no disco desde a leitura, não sobrescreve; nome validado contra `..`, caminho absoluto e arquivo fora de `agents/` (RNF31).
- Backup antes de alterar o `settings.json`; se o arquivo mudou desde a prévia, cancelar (RNF14).
- Só acrescentar hooks próprios; nunca tocar em entradas de terceiros (RN-09, RNF13).

## Repositório
- Nada de dados pessoais, caminhos locais, tokens ou segredos em fixtures, testes, logs ou docs.
- Não ler nem exibir `.env*` nem `sandbox/.spike/` fora de uma tarefa que exija, e nunca versionar.
- Nenhum deploy por agente ou CI (RNF29, plano §9).
