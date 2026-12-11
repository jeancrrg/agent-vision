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

## Revisão 2026-12-11: recusa da `.claude` global
Decisão do usuário, após a revisão de segurança da US-01. Complementa a decisão acima, que só conferia o nome da pasta, e a `~/.claude` tem o mesmo nome.

### Motivo
- Os hooks gravados no `settings.json` global valem para todos os repositórios. Como o comando aponta para `${CLAUDE_PROJECT_DIR}/.claude/agent-vision/collector.mjs`, o Claude Code executaria o `collector.mjs` que houvesse em qualquer repositório aberto, inclusive de terceiros.
- A permissão da pasta alcançaria as credenciais e os transcripts de todos os projetos.

### Decisão
- Na escolha da pasta, depois de conferir o nome e antes de salvar ou pedir escrita, o app verifica na raiz da pasta escolhida só a existência de `.credentials.json`, `history.jsonl` e `projects`. Nada é aberto, lido nem listado.
- Havendo qualquer um deles, arquivo ou pasta, a escolha é recusada como pasta global. Nada é salvo e a escrita não é pedida.
- Se a verificação falhar, a pasta não é aceita.

### Limite do navegador
Ao escolher uma pasta errada (outro nome ou a global), o navegador já concedeu a leitura dela antes de o app poder conferir. O app não lê o conteúdo nem guarda o handle; o limite, nesse intervalo, é imposto pelo código, não pelo navegador.

### Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Conferir o caminho da pasta | O navegador não informa o caminho nem a pasta pai |
| Só orientar no texto da tela | Não impede o erro, que tem efeito em todos os repositórios |
| Ler o conteúdo dos arquivos para identificar a pasta | Leria credenciais; a existência basta |

### Consequências
- (+) Uma `.claude` global já usada não é salva nem recebe hooks.
- (−) É uma heurística: uma `.claude` global que ainda não tenha nenhuma das três entradas é aceita.
- (−) Uma `.claude` de projeto que contenha uma entrada com um desses nomes é recusada.
- (−) A conferência vale na escolha; projeto salvo antes desta revisão não é conferido de novo.
