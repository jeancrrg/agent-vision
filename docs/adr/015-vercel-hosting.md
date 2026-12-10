# ADR-015: Hospedagem na Vercel

**Status:** Aceito · 2026-12-10 · Provedor escolhido: **Vercel**

## Contexto
O app é estático (ADR-001) e exige HTTPS (requisito da File System Access API). A hospedagem só entrega HTML, JS e CSS na primeira visita; a leitura das pastas do projeto acontece inteira no navegador. A CSP deve valer por cabeçalho, e o deploy só acontece com o MVP completo e aprovado (RNF29).

## Decisão
- Hospedar na **Vercel**, plano Hobby, enquanto o projeto for de uso pessoal e não comercial.
- **Deploy manual pelo usuário, só ao fim do MVP** e depois da aprovação dele, pela CLI da Vercel, seguindo o passo a passo do [plano](../refinements/implementation-plan.md) §9.
  - O CI no GitHub Actions roda lint, tipos, testes, auditoria e build, e **não publica**.
  - Sem prévias por pull request e sem token da Vercel no GitHub.
  - Deploy automático por Git desativado em `vercel.json` (`"git": { "deploymentEnabled": false }`).
- **`vercel.json`** com:
  - Cabeçalhos em todas as rotas: `Content-Security-Policy` (a mesma de [`architecture.md`](../refinements/architecture.md) §7, mais `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` negando câmera, microfone, geolocalização e afins.
  - Cache: arquivos em `/assets/*` com `Cache-Control: public, max-age=31536000, immutable`; `index.html` com `no-cache`, para cada deploy chegar na hora.
  - Sem regras de reescrita: as rotas usam hash (ADR-007).
- CSP mantida também em `<meta>`, para valer em desenvolvimento local e em qualquer troca futura de provedor.
- Vercel Analytics e Speed Insights **desligados** (RNF02, RNF03).
- Domínio: subdomínio `*.vercel.app` até a Fase 7; domínio próprio opcional, decidido na questão Q4 do plano.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| VPS Hostinger (já contratada) | Sem custo extra, mas exige manter nginx, certificado, atualizações e firewall, sem CDN nem prévias, para servir arquivos estáticos. Fica reservada para um futuro backend (ADR-001) |
| Integração Git automática da Vercel | Publicaria mesmo com testes falhando |
| Cloudflare Pages / Netlify | Equivalentes; a Vercel foi escolhida pela preferência do responsável |
| GitHub Pages | Não permite cabeçalhos (CSP e `frame-ancestors` só por `<meta>`) |

## Consequências
- (+) HTTPS, CDN e rollback sem manutenção de servidor.
- (+) CSP e cabeçalhos de segurança aplicados de verdade por cabeçalho HTTP.
- (−) O plano Hobby não permite uso comercial. Se o agent-vision virar produto pago: plano Pro (cerca de US$ 20/mês) ou migração para a VPS.
- (−) O app só é validado em hospedagem real no fim; até lá, os cabeçalhos são testados no build local.
- (−) A troca de provedor exige refazer `vercel.json` em outro formato; o build continua o mesmo.
