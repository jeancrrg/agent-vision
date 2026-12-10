# ADR-010: Privacidade por padrão

**Status:** Proposto · 2026-12-10

## Contexto
Os payloads dos hooks trazem o prompt completo, a última resposta do assistente e as entradas das ferramentas. Projetos podem conter código e dados sensíveis.

## Decisão
- O coletor aplica uma **lista de campos permitidos** (RN-07) antes de gravar; tudo o mais é descartado, inclusive campos novos que o Claude Code venha a enviar.
- A descrição da chamada é cortada em 200 caracteres.
- O site não faz requisições depois de carregado: CSP com `connect-src 'none'`, fontes do sistema, nenhum recurso externo, sem analytics.
- Escrita no projeto só por um serviço com caminhos permitidos e sempre depois de prévia e confirmação.

## Alternativas consideradas
- Lista de campos proibidos: falha aberta quando surgir um campo novo.
- Gravar prompt com opção de ocultar: risco de vazar via git ou compartilhamento.

## Consequências
- (+) Os eventos podem ser compartilhados sem expor código ou conversa.
- (−) O app não mostra o texto dos pedidos; só a descrição curta das chamadas.
