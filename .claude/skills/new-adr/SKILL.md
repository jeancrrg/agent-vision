---
name: new-adr
description: Use ao registrar uma decisão de arquitetura nova.
---

# Novo ADR

Quem escreve: `architect-agent`.

Registrar quando a decisão muda camada, contrato, dependência, segurança, implantação ou é difícil de reverter.

Arquivo: `docs/adr/NNN-nome-curto.md`, com o próximo número livre; números não são reutilizados.

```markdown
# ADR-NNN: Título

**Status:** Proposto · AAAA-MM-DD

## Contexto
## Decisão
## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
## Consequências
- (+)
- (−)
```

Depois de escrever:
1. Atualizar `architecture.md` (versão e data) e a rastreabilidade do plano §4, se preciso.
2. ADR que substitui outro marca o antigo como "Substituído por ADR-NNN"; não apagar.
3. Só o usuário aprova a mudança para **Aceito**.
