---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "apps/web/e2e/**"
  - "fixtures/**"
---

# Testes

Níveis conforme ADR-012. Fixtures só sintéticas ou anonimizadas. Nome do teste cita a história (ex.: `US-14: ...`). Teste que falha é reportado, nunca desativado para passar.
