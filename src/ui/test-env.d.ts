/// <reference types="@testing-library/jest-dom/vitest" />

declare module 'node:fs' {
	export function readFileSync(path: string, encoding: 'utf8'): string;
}
