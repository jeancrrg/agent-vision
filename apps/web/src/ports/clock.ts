/** Relógio injetado, para as regras com prazo serem testáveis (RN-02, RN-05). */
export interface Clock {
  now(): Date;
}
