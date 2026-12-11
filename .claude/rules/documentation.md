---
paths:
  - "docs/**"
  - "CLAUDE.md"
  - "TEAM.md"
  - ".claude/**"
---

# Documentação

## Convenções
- Documentos em português; nomes de arquivo em inglês, kebab-case curto, sem preposições.
- Citar por ID (RF, RNF, RN, ADR, US) em vez de repetir o conteúdo.
- Versão e data no cabeçalho dos documentos de `refinements/`.

## Onde cada coisa vive
| Assunto | Arquivo | Dono |
|---|---|---|
| Requisitos e regras | `docs/refinements/requirements.md` | usuário; mudança só com aprovação |
| Arquitetura e contrato | `docs/refinements/architecture.md` | `architect-agent` |
| Decisões | `docs/adr/` | `architect-agent` |
| Plano e fases | `docs/refinements/implementation-plan.md` | `tech-lead-agent` |
| Roteiro manual executado | `docs/refinements/manual-test-*.md` | `qa-engineer-agent` |
| Protótipos | `docs/prototypes/` | `web-engineer-agent` |
| Time e fluxo | `TEAM.md`, `CLAUDE.md`, `.claude/` | `tech-lead-agent` |

Decisão nova vira ADR; mudança de regra ou contrato atualiza o documento no mesmo PR. Divergência entre documentos, ou entre documento e código, é reportada ao usuário, nunca resolvida por suposição.
