import { randomBytes } from 'node:crypto';

const ALPHABET: string = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const TIME_LENGTH: number = 10;
const RANDOM_LENGTH: number = 16;

export function createUlid(time: number): string {
	let remaining: number = time;
	let prefix: string = '';
	for (let index: number = 0; index < TIME_LENGTH; index += 1) {
		prefix = ALPHABET.charAt(remaining % ALPHABET.length) + prefix;
		remaining = Math.floor(remaining / ALPHABET.length);
	}
	const suffix: string = Array.from(randomBytes(RANDOM_LENGTH), (byte: number): string =>
		ALPHABET.charAt(byte % ALPHABET.length),
	).join('');
	return prefix + suffix;
}
