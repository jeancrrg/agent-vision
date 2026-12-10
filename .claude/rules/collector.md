---
paths:
  - "packages/collector/**"
---

# Coletor

- Zero dependências de execução (ADR-013), um arquivo no build.
- Sai sempre com código 0 e não escreve na saída padrão (RNF11).
- Grava só os campos de RN-07.
- p95 < 150 ms sem tokens e < 1 s com tokens (RNF06).
- Hook registrado na forma `command` + `args`, sem shell (Fase 0).
