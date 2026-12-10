// os matchers do jest-dom vêm do vitest.setup.ts, que fica fora deste tsconfig
/// <reference types="@testing-library/jest-dom/vitest" />

// o Vitest entrega CSS vazio até com ?raw; o teste de contraste lê o arquivo pelo Node, sem
// trazer os tipos do Node para o código do navegador
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
}
