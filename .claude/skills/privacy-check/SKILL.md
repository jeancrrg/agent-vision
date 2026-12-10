---
name: privacy-check
description: Use ao revisar entregas que tocam coletor, escrita em arquivos, CSP ou dependências.
---

# Verificação de privacidade

1. Eventos e fixtures: nenhum campo fora de RN-07.
2. Coletor: sem `dependencies`; nada escrito na saída padrão.
3. Código e build do app: procurar `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` e URLs `http`.
4. CSP com `connect-src 'none'`.
5. Escritas passam pelo serviço com lista de caminhos permitidos.
6. `pnpm audit` sem vulnerabilidade alta ou crítica.
