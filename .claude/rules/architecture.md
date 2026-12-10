---
paths:
  - "apps/web/src/**"
---

# Arquitetura

Dependências: `ui → application → domain`; `adapters` implementam `ports`; `domain` não importa `ui`, `adapters`, React, DOM nem I/O (ADR-006). O worker lê e projeta; o store Zustand só recebe snapshots e patches. A cena do escritório só lê o store (ADR-016).
