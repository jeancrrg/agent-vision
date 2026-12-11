---
paths:
  - "src/ui/**"
  - "docs/design/**"
  - "index.html"
---

# Design system

`docs/design/design-system.html` é a fonte das telas. Toda tela, componente visual e texto de tela segue o quadro correspondente. Vale para todo o time.

## Quadros
| Quadro no HTML | Tela |
|---|---|
| Ao vivo · tema claro, tema escuro, largura mínima 1280 px | `ao-vivo` |
| Modo apresentação · 1920 px | `?apresentacao=1` |
| Time | `time` |
| Histórico · lista | `historico` |
| Histórico · detalhe e replay | `sessao/:sid` |
| Resumo do time | `resumo` |
| Projetos / onboarding | `/` |
| Instalar monitoramento | `monitoramento` |
| Diagnóstico | diagnóstico (US-22) |
| Navegador sem suporte | navegador sem suporte |
| Estados vazios e de erro | todas |

## Como ler
- O HTML é um pacote: `<script type="__bundler/template">` guarda a página em JSON e `<script type="__bundler/manifest">` guarda os arquivos por id, em base64 e às vezes gzip. Cada quadro é outro pacote no mesmo formato, referenciado pelo id no `iframe`.
- Extrair em pasta temporária fora do repositório e só ler: nunca executar script do pacote nem versionar o que foi extraído. Os revisores, que não gravam arquivo, decodificam em memória.
- Apoio: `docs/design/design-plan.md`, `tokens.md` e `robots.md`.

## Como seguir
- Reproduzir estrutura, medidas, espaçamentos, tipografia, cores, ícones, arte e textos do quadro.
- Valores viram token em `ui/theme/`; textos vão para `ui/texts.ts`; arte vira arquivo local em `ui/assets/`.
- Nunca copiar URL, fonte remota ou script do HTML (RNF02, RNF03).
- O usuário pode pedir mudança em relação ao quadro; o pedido vale e é citado na entrega.

## Quando não dá para seguir
- Requisito, regra de negócio, ADR, privacidade e acessibilidade prevalecem sobre o quadro (ex.: o app pede a pasta `.claude`, nunca a raiz do projeto, RN-14).
- Dado de exemplo do quadro que o app ainda não tem não é inventado.
- Estado sem quadro é montado com os tokens e o kit.
- Todo desvio é listado na entrega, com o motivo. Divergência entre o HTML e outro documento vai ao usuário.

## Pronto
- Tela comparada com o quadro em 1440×900 e 1280×800, nos dois temas.
- Desvios listados.
