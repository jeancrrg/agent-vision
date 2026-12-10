---
name: implement-story
description: Use para implementar uma história (US) do começo ao fim com o time.
---

# Implementar história

1. Ler a história em `docs/user-stories/` e os RF, RN e ADR citados. Criar a branch `feature/us-NN-descricao`.
2. Contrato, camada ou decisão afetada: consultar `architect-agent`.
3. Núcleo: o tech lead escreve teste e código do domínio e do contrato.
4. Implementação: `integration-engineer-agent` e `web-engineer-agent`, em paralelo se independentes.
5. Aceite: `qa-engineer-agent`, um teste por critério.
6. Revisão: `code-reviewer-agent`; `security-reviewer-agent` quando aplicável. Corrigir até não haver bloqueante.
7. Conferir o pronto e fazer o commit; atualizar o plano.

## Pronto
- [ ] Critérios de aceite cobertos por testes que passam
- [ ] Lint, tipos e auditoria sem erro; cobertura dentro de RNF24
- [ ] Acessível por teclado; textos pt-BR no módulo
- [ ] Revisões sem achado bloqueante
- [ ] Documentação atualizada
