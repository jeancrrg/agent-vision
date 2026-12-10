---
name: privacy-check
description: Use ao revisar entregas que tocam coletor, escrita em arquivos, CSP ou dependências.
---

# Verificação de privacidade

Quem executa: `security-reviewer-agent`.

| # | Verificação | Como | Referência |
|---|---|---|---|
| 1 | Eventos e fixtures sem campo fora da lista | ler `fixtures/` e o filtro do coletor | RN-07 |
| 2 | Coletor sem `dependencies`, sem saída padrão, saída sempre 0 | `package.json`, Grep de `console.` e `process.stdout` | RNF11, ADR-013 |
| 3 | Sem rede no app | Grep de `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `EventSource(`, URLs `http` no código e no `dist` | RNF02 |
| 4 | CSP intacta | `vercel.json` e `<meta>` do build com `connect-src 'none'` | arquitetura §7 |
| 5 | Acesso só à `.claude` e escrita só em caminhos permitidos | recusa de outra pasta, de `..` e de caminho absoluto; serviço único de escrita | RNF04, RNF31, RN-14 |
| 6 | `settings.json` seguro | prévia, backup, concorrência, hooks de terceiros intactos | RN-09, RNF13, RNF14 |
| 7 | Conteúdo exibido como texto | Grep de `dangerouslySetInnerHTML` e sanitização | arquitetura §7 |
| 8 | Dependências | `pnpm audit --audit-level high`, versão fixa, origem do pacote | RNF05 |
| 9 | Sem segredo ou dado pessoal no repositório | Grep em fixtures, testes e docs | privacidade |

O nome `EventSource` também é uma porta do projeto: conferir se o achado é a API do navegador. Item que não puder rodar é `NÃO VALIDADO`, não aprovado.
