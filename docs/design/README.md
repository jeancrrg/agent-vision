# Design system do agent-vision

Desenhado no Claude Design e exportado para cá. **Este diretório é a fonte da verdade do visual**;
o artifact é onde ele é editado.

| Arquivo | O que responde |
|---|---|
| `componentes.md` | medidas, variantes, estados e acessibilidade de cada peça do kit |
| `telas/ao-vivo.md` | a tela principal: grade, duas faixas de largura, sobreposições |
| `telas/time.md` | lista de agentes, cor do agente e edição de instruções |
| `telas/resumo.md` | KPIs e barras por agente |
| `telas/apresentacao.md` | modo demo em 1920×1080 |
| `telas/onboarding.md` | projetos, instalação do monitoramento, navegador sem suporte |
| `telas/estados.md` | os seis estados vazios e de erro |
| `cena.md` | o mapa 550×350, as três áreas e a tabela evento → cena |
| `robos.md` | tamanhos, variações, poses e identidade do robô |
| `reference/*.dc.html` | **as pranchas**, pixel a pixel. Abra no navegador quando o texto não bastar |

Os tokens não ficam aqui: eles são código, em `src/ui/tokens/`.
As fontes (Inter, JetBrains Mono, Pixelify Sans) precisam ser empacotadas localmente —
as pranchas de referência as carregam pela web só para visualização.

## Quando o design mudar

1. Mude no artifact do Claude Design.
2. Exporte de novo tokens, pranchas e arte.
3. Rode `node scripts/design-check.mjs` e corrija o código que ficou para trás.

O caminho contrário — mudar o CSS e deixar o design para depois — é o que faz design system morrer.
