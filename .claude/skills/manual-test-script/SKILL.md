---
name: manual-test-script
description: Use para conduzir o roteiro manual ponta a ponta no sandbox.
---

# Roteiro manual

Quem executa: `qa-engineer-agent`.

## Pré-condições
- App em build local, aberto no Chrome ou Edge.
- `sandbox/` com os agentes `alpha`, `beta`, `gamma` e o orquestrador.
- Fase com as funções testadas já implementada; passo sem função existente é `não executado`.

## Passos
1. Seguir `docs/refinements/implementation-plan.md` §6, na ordem.
2. Para cada passo: passou, falhou ou não executado, com evidência.
3. Passos que dependem de ação na interface, no seletor de pastas ou no Claude Code interativo são pedidos ao usuário.
4. Manter a aba Rede do DevTools aberta durante todo o roteiro.
5. Gravar em `docs/refinements/manual-test-AAAA-MM-DD.md`, com sistema operacional, versões de navegador, Node e Claude Code.

## Registro
| Passo | Ação | Esperado | Resultado | Evidência |
|---|---|---|---|---|

Não anexar transcripts nem payloads brutos: contêm prompts e caminhos locais.
