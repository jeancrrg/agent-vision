---
paths:
  - "docs/**"
  - "CLAUDE.md"
  - "TEAM.md"
  - ".claude/**"
---

# Documentação

## Convenções
- Documentos em português; nomes de arquivo em inglês, kebab-case curto, sem preposições. Exceção: `docs/design/` mantém os nomes do pacote exportado do design system (`componentes.md`, `telas/`, `reference/*.dc.html`), para que a próxima exportação substitua os arquivos sem renomear.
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
| Design system | `docs/design/`, `src/ui/tokens/`, `src/ui/assets/pixel/` | exportado do design system; mudança só com aprovação do usuário |
| Time e fluxo | `TEAM.md`, `CLAUDE.md`, `.claude/` | `tech-lead-agent` |

Decisão nova vira ADR; mudança de regra ou contrato atualiza o documento no mesmo PR. Divergência entre documentos, ou entre documento e código, é reportada ao usuário, nunca resolvida por suposição.
