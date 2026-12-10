# ADR-001: App web estático, sem backend

**Status:** Proposto · 2026-12-10

## Contexto
O usuário quer acessar o agent-vision pelo navegador, sem instalar nada além do monitoramento no projeto. Os dados (agentes, execuções, tokens) são do computador do usuário e não devem sair dele. O MVP tem um usuário só, sem login.

## Decisão
O app é uma SPA estática (HTML, JS, CSS) servida por hospedagem estática com HTTPS. Todo o processamento acontece no navegador. Não existe servidor de aplicação, banco remoto nem API.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| App local (servidor em `localhost`) | Exige instalar e manter um processo rodando; não é acessível como site |
| App hospedado com backend que recebe eventos | Dados saem do computador; exige autenticação, armazenamento e custo |
| App desktop (Electron/Tauri) | Distribuição e atualização mais pesadas; fora do objetivo "abrir no navegador" |

## Consequências
- (+) Zero custo de servidor, zero dados pessoais armazenados remotamente.
- (+) Deploy simples e reversível.
- (−) Depende de API do navegador para ler arquivos (ADR-003), o que limita a Chrome e Edge.
- (−) Sem colaboração entre pessoas no MVP; um futuro modo multiusuário exigirá novo ADR.
- (−) Os dados do navegador (IndexedDB) ficam presos àquele navegador. Aceitável porque a fonte de verdade são os eventos no projeto (RNF15).

## Funcionalidades avaliadas que pediriam backend
| Funcionalidade | Precisa de backend? | No MVP? |
|---|---|---|
| Ver time, ao vivo, histórico, resumo | Não: tudo está na pasta do projeto | Sim |
| Guardar projetos e preferências | Não: IndexedDB | Sim |
| Ver de outro computador ou do celular | Sim: os eventos precisariam sair da máquina | Não |
| Compartilhar uma sessão ou o time com colegas | Sim (ou exportar arquivo, sem backend) | Não |
| Juntar histórico de várias máquinas ou pessoas | Sim: banco central | Não |
| Login e permissões | Sim | Não |
| Notificações (ex.: agente sem sinal) | Não: notificação do navegador com a aba aberta | Pós-MVP |

## Quando reavaliar
Qualquer item "Sim" da coluna backend entrar no escopo. A troca prevista é acrescentar um adaptador `EventSource` remoto e um serviço de ingestão, sem mudar o domínio (ADR-006).
