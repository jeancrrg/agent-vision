# ADR-017: Acesso restrito à pasta `.claude`

**Status:** Aceito · 2026-12-10 (decisão do usuário)

## Contexto
O app pedia a pasta raiz do projeto, o que dava leitura e escrita sobre todo o repositório, inclusive código e segredos. Ele só precisa dos agentes, do `settings.json` e dos próprios arquivos de controle, todos dentro ou capazes de ficar dentro de `.claude`.

## Decisão
- O usuário escolhe a pasta `.claude` do projeto no seletor. Qualquer pasta com outro nome é recusada, e o app nunca pede acesso à raiz nem a outra pasta.
- Todos os arquivos de controle ficam em `.claude/agent-vision/`: coletor, eventos, log de erros, backup do `settings.json` e um `.gitignore` próprio para os arquivos locais.
- O app lê `agents/`, `settings.json` e `agent-vision/`; escreve só em `settings.json` e `agent-vision/`, após confirmação.
- O app não lê nem altera o `.gitignore` da raiz.
- O coletor escreve só em `.claude/agent-vision/`.
- Como o navegador não informa a pasta pai, o app pede o nome do projeto ao adicioná-lo.

## Exceção autorizada
Para contar tokens (RF15, RN-08), o coletor lê o transcript indicado pelo hook, que o Claude Code guarda em `~/.claude/projects/`, fora da `.claude` do projeto. É a única leitura externa, autorizada pelo usuário em 2026-12-10. Vale só para o caminho recebido do hook, em arquivo `.jsonl` sob `~/.claude/projects/`, para somar tokens, sem gravar conteúdo. Qualquer outra leitura externa exige nova autorização e novo ADR.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Pedir a raiz e limitar os caminhos por código | A permissão do navegador continuaria valendo para tudo |
| Manter `.agent-vision/` na raiz | Exige acesso à raiz |

## Consequências
- (+) O limite é imposto pelo navegador, não só pelo código.
- (+) Código e segredos do projeto ficam inalcançáveis pelo app.
- (−) No Linux o seletor pode esconder pastas iniciadas por ponto; a interface precisa orientar (Ctrl+H).
- (−) O nome do projeto passa a ser digitado.
- (−) Os eventos ficam dentro de `.claude`, junto da configuração do Claude Code.
