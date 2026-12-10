import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';

interface Observed {
  /** Requisições para fora da origem do app (RNF02). */
  external: string[];
  /** Erros de console e exceções não tratadas. */
  errors: string[];
}

/** Todo teste falha se houver requisição externa, WebSocket ou erro no console. */
export const test = base.extend<{ observed: Observed }>({
  observed: [
    async ({ context, baseURL }, use) => {
      const observed: Observed = { external: [], errors: [] };
      context.on('request', (request) => {
        const url = request.url();
        if (!url.startsWith('data:') && !url.startsWith(`${baseURL}/`)) observed.external.push(url);
      });
      context.on('page', (page) => {
        page.on('websocket', (socket) => observed.external.push(socket.url()));
        page.on('pageerror', (error) => observed.errors.push(error.message));
        page.on('console', (message) => {
          if (message.type() === 'error') observed.errors.push(message.text());
        });
      });

      await use(observed);

      expect(observed.external, 'requisições externas').toEqual([]);
      expect(observed.errors, 'erros no console').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function expectNoSeriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target.join(' ')) }));
  expect(serious).toEqual([]);
}
