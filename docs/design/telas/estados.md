# Estados vazios e de erro

Prancha: `docs/design/reference/Estados.dc.html`. Seis células de 448×384, cada uma com rótulo em
caixa alta e um bloco vazio de 424×330. Todo estado tem **uma** ação primária, e nenhum é um beco sem saída.

| Estado | Quando | Ação |
|---|---|---|
| Sem projeto | nenhuma pasta aberta | Abrir escritório |
| Sem sessão ativa | pasta aberta, nenhuma sessão rodando — escritório com as luzes apagadas | Trocar de projeto |
| Permissão expirada | o navegador fechou o acesso à pasta (RF02) | Reautorizar |
| Erro de leitura | `.agent-vision/events.jsonl` sumiu ou está bloqueado | Tentar de novo |
| Instruções mudaram no disco | o `.md` do agente mudou fora do app durante a edição; nada foi sobrescrito | Recarregar do disco |
| Carregando | sessão abrindo | skeleton, sem botão |

O estado de erro nunca some sozinho e nunca aparece como toast: fica no lugar do conteúdo.
