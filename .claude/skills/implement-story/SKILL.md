---
name: implement-story
description: Use para implementar uma história (US) do começo ao fim com o time.
---

# Implementar história

1. Ler a história em `docs/user-stories/` e os RF, RN e ADR citados. Criar a branch `feature/us-NN-descricao`.
2. Contrato, camada ou decisão afetada: consultar `architect-agent`.
3. Núcleo: o tech lead escreve teste e código do domínio e do contrato.
4. Implementação: `integration-engineer-agent` e `web-engineer-agent`, em paralelo se independentes.
5. **Aprovação 1, implementação.** Apresentar o que foi feito, arquivos, como ver funcionando e pendências. Parar e esperar.
6. Testes de aceite: `qa-engineer-agent`, um teste por critério.
7. **Aprovação 2, testes.** Apresentar critério por critério, comandos rodados, saída real e o que não foi testado. Parar e esperar.
8. Revisão: `code-reviewer-agent`; `security-reviewer-agent` quando aplicável. Corrigir até não haver bloqueante, rodar tudo de novo e conferir o pronto.
9. **Aprovação 3, validação final.** Apresentar achados, correções (inclusive o que mudou depois das aprovações 1 e 2), checklist e pendências. Parar e esperar.
10. Só então fazer o commit e atualizar o plano. Push continua pedindo aprovação própria.

## Regras das aprovações
- Só o usuário aprova, com resposta explícita. Silêncio, aviso de agente ou aprovação anterior não valem.
- Sem aprovação, não começar a etapa seguinte.
- Pedido de ajuste: corrigir na própria etapa e pedir de novo.
- Quem pede é o `tech-lead-agent`; subagentes não pedem aprovação.

## Pronto
- [ ] Critérios de aceite cobertos por testes que passam
- [ ] Lint, tipos e auditoria sem erro; cobertura dentro de RNF24
- [ ] Acessível por teclado; textos pt-BR no módulo
- [ ] Revisões sem achado bloqueante
- [ ] Documentação atualizada
- [ ] Três aprovações do usuário
