/**
 * Origem dos eventos de uma ferramenta (RNF27).
 * Provisória: o tipo do evento e a distinção entre inválido e versão desconhecida (RN-11)
 * dependem do contrato v1, definido na Fase 3.
 */
export interface EventSource<Event> {
  /** Valor do campo `source` do contrato, ex.: "claude-code". */
  readonly source: string;
  /** Null quando o registro não representa um evento. */
  map(raw: unknown): Event | null;
}
