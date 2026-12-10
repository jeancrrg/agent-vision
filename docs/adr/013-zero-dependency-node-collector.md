# ADR-013: Coletor em Node.js sem dependências

**Status:** Aceito · 2026-12-10

## Contexto
O coletor roda a cada hook, no computador do usuário, dentro do projeto dele. Precisa ser rápido, seguro, legível e instalável pelo navegador (que só grava arquivos, não roda `npm install`).

## Decisão
- Fonte em TypeScript em `src/collector`, empacotada com esbuild num único `collector.mjs` (ESM, Node 18+), sem dependências em tempo de execução.
- Cabeçalho do arquivo com versão e aviso de que é gerado pelo agent-vision.
- O app embute o arquivo no build e o grava em `.agent-vision/` na instalação; a versão gravada é comparada com a do app para oferecer atualização.
- Sempre sai com código 0 e sem saída padrão; erros vão para `collector-errors.log`.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Script shell / PowerShell | Dois scripts para manter; difícil calcular tokens |
| Pacote npm executado com `npx` | Rede a cada hook; lento; supply chain |
| Binário compilado (Go/Rust) | Não pode ser gravado pelo navegador de forma portátil entre sistemas |

## Consequências
- (+) Um arquivo legível, auditável, igual em todos os sistemas.
- (−) Depende de `node` no PATH (já é requisito do Claude Code).

## Revisão (2026-12-10)
Por [ADR-017](017-claude-folder-access.md), o coletor é gravado em `.claude/agent-vision/`.
## Revisão (2026-12-10)
Por [ADR-018](018-single-npm-project.md), a fonte do coletor passa de `src/collector` para `src/collector`.
