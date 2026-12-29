// agent-vision · identidade visual do agente (ADR-011: cor e robô determinísticos pelo nome)
//
// Ordem de decisão da cor, nesta ordem:
//   1. escolha do time na aba Time (guardada no app, por projeto)
//   2. hash do nome do agente
//   3. se a cor já for de outro agente do mesmo time, anda para a próxima livre
// Duas cores iguais no mesmo time nunca acontecem: a cor é o que identifica o
// robô na cena, no feed e nos gráficos.

export const CORES = ['ciano', 'âmbar', 'violeta', 'lima', 'rosa', 'azul', 'coral', 'menta', 'magenta', 'areia', 'índigo', 'esmeralda'] as const;
export type IndiceCor = 1|2|3|4|5|6|7|8|9|10|11|12;

/** FNV-1a 32 bits: estável entre execuções, versões e máquinas. */
export function hash(nome: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < nome.length; i++) {
    h ^= nome.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export const corPadrao = (nome: string): IndiceCor => ((hash(nome) % 12) + 1) as IndiceCor;
/** 12 variações de cabeça/visor/antena do sprite. */
export const varianteRobo = (nome: string): number => (hash(nome + '#robo') % 12);

/**
 * Resolve as cores de um time inteiro de uma vez. Determinístico: o resultado
 * só depende dos nomes e das escolhas manuais, nunca da ordem de chegada.
 */
export function coresDoTime(
  todos: string[],
  escolhas: Record<string, IndiceCor> = {},
): Record<string, IndiceCor> {
  // o orquestrador fica fora da paleta: ele é dourado (--orchestrator)
  const nomes = todos.filter((n) => n !== 'orquestrador');
  const out: Record<string, IndiceCor> = {};
  const usadas = new Set<number>();
  for (const n of [...nomes].sort()) {
    const e = escolhas[n];
    if (e && !usadas.has(e)) { out[n] = e; usadas.add(e); }
  }
  for (const n of [...nomes].sort()) {
    if (out[n]) continue;
    let i = corPadrao(n);
    for (let k = 0; k < 12 && usadas.has(i); k++) i = ((i % 12) + 1) as IndiceCor;
    out[n] = i; usadas.add(i);
  }
  return out;
}

/** var(--a1) … var(--a12); o orquestrador é o único fora da paleta. */
export const varCor = (i: IndiceCor) => `var(--a${i})`;
export const COR_ORQUESTRADOR = 'var(--orchestrator)';

/** Estado do agente: ícone + texto, nunca só cor (RNF21). */
export const ESTADOS = {
  ativo:   { icone: 'play',  texto: 'Ativo',          cor: 'var(--state-active)' },
  feito:   { icone: 'check', texto: 'Concluído',      cor: 'var(--state-done)' },
  semSinal:{ icone: 'warn',  texto: 'Sem sinal',      cor: 'var(--state-no-signal)' },
  parado:  { icone: 'pause', texto: 'Aguardando',     cor: 'var(--state-idle)' },
  nunca:   { icone: 'never', texto: 'Nunca chamado',  cor: 'var(--state-never)' },
} as const;
export type Estado = keyof typeof ESTADOS;
