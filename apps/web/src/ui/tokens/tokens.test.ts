import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// caminho relativo à raiz do repositório, de onde o Vitest roda
const css = readFileSync('apps/web/src/ui/tokens/tokens.css', 'utf8');

function themeBlock(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`Bloco ${selector} não encontrado`);
  const body = css.slice(start, css.indexOf('}', start));
  return new Map(
    [...body.matchAll(/(--color-[\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!]),
  );
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

// o claro é o padrão (:root); o escuro entra pelo atributo data-theme
const light = themeBlock(':root');
const dark = themeBlock(":root[data-theme='dark']");

const surfaces = ['bg', 'surface-1', 'surface-2', 'surface-3'];
const texts = [
  'text',
  'text-2',
  'text-muted',
  'accent',
  'active',
  'done',
  'no-signal',
  'idle',
  'never-called',
  'danger',
  'gold',
  ...Array.from({ length: 12 }, (_, i) => `agent-${i + 1}`),
];

describe('US-04: tokens de cor', () => {
  it('os dois temas definem os mesmos tokens', () => {
    expect([...light.keys()].sort()).toEqual([...dark.keys()].sort());
    expect(dark.size).toBeGreaterThanOrEqual(30);
  });

  describe.each([
    ['escuro', dark],
    ['claro', light],
  ])('tema %s (RNF20, WCAG 2.2 AA)', (_name, theme) => {
    const color = (token: string) => {
      const value = theme.get(`--color-${token}`);
      if (!value) throw new Error(`token ausente: ${token}`);
      return value;
    };

    it.each(texts)('texto %s tem 4,5:1 sobre todas as superfícies', (token) => {
      for (const surface of surfaces) {
        expect(contrast(color(token), color(surface)), surface).toBeGreaterThanOrEqual(4.5);
      }
    });

    it('texto sobre o acento tem 4,5:1', () => {
      expect(contrast(color('on-accent'), color('accent'))).toBeGreaterThanOrEqual(4.5);
    });

    it('borda forte e foco têm 3:1 sobre as superfícies', () => {
      for (const surface of surfaces) {
        expect(contrast(color('border-strong'), color(surface))).toBeGreaterThanOrEqual(3);
        expect(contrast(color('focus'), color(surface))).toBeGreaterThanOrEqual(3);
      }
    });
  });
});
