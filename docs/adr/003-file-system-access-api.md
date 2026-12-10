# ADR-003: Leitura local pela File System Access API

**Status:** Aceito · 2026-12-10

## Contexto
Sem backend (ADR-001), o navegador precisa ler e escrever arquivos do projeto e lembrar o acesso entre visitas.

## Decisão
Usar a File System Access API (`showDirectoryPicker`, `FileSystemDirectoryHandle`, `createWritable`). Os handles ficam no IndexedDB. Ao reabrir, o app chama `queryPermission` e, se preciso, `requestPermission` num clique do usuário. Suporte restrito a Chrome e Edge desktop; outros navegadores veem uma tela explicativa.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| `<input webkitdirectory>` | Só leitura, sem persistência, sem releitura incremental |
| Arrastar e soltar a pasta | Mesmas limitações; sem escrita |
| Origin Private File System | Não enxerga a pasta do projeto |

## Consequências
- (+) Leitura e escrita reais na pasta, com permissão explícita do usuário.
- (−) Firefox e Safari ficam de fora no MVP.
- (−) A permissão pode expirar entre sessões do navegador; a interface precisa tornar a reautorização trivial (RF02).
- (−) Não há eventos de mudança estáveis; a atualização é por leitura periódica (ADR-005).

## Revisão (2026-12-10)
Por [ADR-017](017-claude-folder-access.md), o handle guardado é o da pasta `.claude`, não o da raiz do projeto.
