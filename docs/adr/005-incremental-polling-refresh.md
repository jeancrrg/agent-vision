# ADR-005: Atualização por leitura incremental periódica

**Status:** Proposto · 2026-12-10

## Contexto
A tela ao vivo precisa refletir eventos em até 3 s (RNF07). A File System Access API não tem notificação de mudança estável em todos os navegadores suportados.

## Decisão
A cada 2 s, com a aba visível, o worker consulta `getFile()` de cada arquivo relevante e compara tamanho e `lastModified`. Se cresceu, lê só os bytes a partir do último offset (`file.slice(offset)`). Se encolheu, relê do zero. Com a aba oculta, o ciclo pausa. `FileSystemObserver` pode substituir o ciclo quando estiver estável, atrás da mesma porta.

## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| `FileSystemObserver` já no MVP | Ainda experimental; comportamento varia |
| Reler tudo a cada ciclo | Custo cresce com o histórico |
| Intervalo de 1 s | Mais custo sem ganho perceptível |

## Consequências
- (+) Simples, previsível e testável com relógio falso.
- (−) Latência mínima de até 2 s.
- (−) Listar a pasta `events/` a cada ciclo; mitigado listando a pasta a cada 10 s e só os arquivos de sessões ativas a cada 2 s.
