---
name: implement-story
description: Use para implementar uma história (US) do começo ao fim com o time.
---

# Implementar história

Quem executa: `tech-lead-agent`. Visão geral do fluxo em `TEAM.md`.

## Antes de começar
- A história existe em `docs/user-stories/` e tem critérios verificáveis.
- A fase dela pode começar (plano §3) e as dependências estão prontas.
- `git status` revisado; trabalho alheio não commitado é avisado ao usuário.

## Passos
1. Ler a história e os RF, RN, RNF e ADR citados. Criar a branch `feature/phase-<fase>-<descricao>` (plano §8.9).
2. Quebrar em tarefas com dono, arquivos e ordem.
3. Contrato, camada, porta ou decisão afetada: consultar `architect-agent`.
4. Núcleo: `integration-engineer-agent` implementa o contrato e `web-engineer-agent` o domínio, quando a história os muda.
5. Implementação: `integration-engineer-agent` e `web-engineer-agent`, em paralelo se independentes; `devops-engineer-agent` se mudar CI, build ou dependência. Nenhum teste novo nesta etapa.
6. Conferir o diff e pedir a verificação ao `code-reviewer-agent`. Nesta etapa a cobertura (P4) fica `NÃO VALIDADO`; ela vale depois dos testes.
7. **Aprovação 1, implementação.** Apresentar o que foi feito, arquivos, como ver funcionando e pendências. Parar e esperar.
8. Testes: `qa-engineer-agent` escreve todos os necessários para cobrir a entrega: unidade, componente, coletor, instalação, E2E e axe, com um teste por critério. Defeito volta ao dono do código.
9. **Aprovação 2, testes.** Apresentar critério por critério, comandos rodados, saída real e o que não foi testado. Parar e esperar.
10. Revisão: `code-reviewer-agent`; `security-reviewer-agent` quando aplicável. O dono de cada arquivo corrige até não haver bloqueante, e o `code-reviewer-agent` verifica de novo.
11. **Aprovação 3, validação final.** Apresentar achados, correções (inclusive o que mudou depois das aprovações 1 e 2), tabela de pronto e pendências. Parar e esperar.
12. Só então fazer o commit e atualizar o plano. Push continua pedindo aprovação própria.

## Regras das aprovações
- Só o usuário aprova, com resposta explícita. Silêncio, aviso de agente ou aprovação anterior não valem.
- Sem aprovação, não começar a etapa seguinte.
- Pedido de ajuste: corrigir na própria etapa e pedir de novo.
- Quem pede é o `tech-lead-agent`; subagentes não pedem aprovação.

## Delegação
```
Objetivo:
História e IDs:
Arquivos:
Interface esperada:
Restrições:
Como verificar:
```

## Pronto
Tabela P1 a P8 de `TEAM.md`, mais:
- [ ] Critérios de aceite cobertos por testes que passam
- [ ] Acessível por teclado; textos pt-BR no módulo
- [ ] Revisões sem achado bloqueante
- [ ] Documentação atualizada
- [ ] Três aprovações do usuário
