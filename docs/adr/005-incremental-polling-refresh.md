# ADR-005: Atualização por leitura incremental periódica

**Status:** Aceito · 2026-12-10 · revisão aceita pelo usuário em 2026-12-11

## Contexto
A tela ao vivo precisa refletir eventos em até 3 s (RNF07). A File System Access API não tem notificação de mudança estável em todos os navegadores suportados.

## Decisão
A cada 2 s, com a aba visível, o worker lista `events/` e consulta `getFile()` dos arquivos novos e dos de sessões ativas; os de sessões inativas ou encerradas são consultados a cada 10 s. Compara tamanho e `lastModified`: se cresceu, lê só os bytes a partir do último offset (`file.slice(offset)`). Se encolheu, relê do zero. Com a aba oculta, o ciclo pausa. `FileSystemObserver` pode substituir o ciclo quando estiver estável, atrás da mesma porta.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| `FileSystemObserver` já no MVP | Ainda experimental; comportamento varia |
| Reler tudo a cada ciclo | Custo cresce com o histórico |
| Intervalo de 1 s | Mais custo sem ganho perceptível |
| Listar `events/` a cada 10 s (decisão anterior) | Sessão nova podia levar mais de 3 s para aparecer (RNF07) |

## Consequências
- (+) Simples, previsível e testável com relógio falso.
- (−) Latência mínima de até 2 s.
- (+) Sessão nova aparece em até 3 s (RNF07).
- (−) Listar `events/` a cada ciclo cresce com o número de sessões; o custo se mede junto de RNF08 e RNF10.
- (−) Sessão inativa que volta a escrever pode levar até 10 s para aparecer.
