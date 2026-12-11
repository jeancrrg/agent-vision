import { describe, expect, it, vi, type MockInstance } from 'vitest';
import { decodeUtf8, InvalidEncodingError } from './utf8-text';

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

function failure(operation: () => unknown): unknown {
	try {
		operation();
	} catch (error: unknown) {
		return error;
	}
	throw new Error('os bytes foram aceitos');
}

describe('decodeUtf8', () => {
	it.each(['', 'abc', 'ação é útil', '日本語', '𝄞 clave', 'a\r\nb\n', '\uFFFD'])(
		'should decode the text when the bytes are valid: %j',
		(text: string) => {
			expect(decodeUtf8(encode(text), 'settings.json')).toBe(text);
		},
	);

	it('should keep the byte order mark so that writing the text back preserves the bytes', () => {
		const bytes: Uint8Array = new Uint8Array([0xef, 0xbb, 0xbf, 0x7b, 0x7d]);

		const text: string = decodeUtf8(bytes, 'settings.json');

		expect(text).toBe('\uFEFF{}');
		expect([...encode(text)]).toEqual([...bytes]);
	});

	it.each<[string, number[]]>([
		['UTF-16 LE with byte order mark', [0xff, 0xfe, 0x7b, 0x00]],
		['UTF-16 BE with byte order mark', [0xfe, 0xff, 0x00, 0x7b]],
		['a Latin-1 accented letter', [0x61, 0xe9, 0x62]],
		['a truncated sequence', [0x61, 0xc3]],
		['a lone continuation byte', [0x80]],
		['an overlong encoding', [0xc0, 0xaf]],
		['an encoded surrogate', [0xed, 0xa0, 0x80]],
	])('should throw InvalidEncodingError when the bytes are %s', (_: string, bytes: number[]) => {
		const error: unknown = failure(() => decodeUtf8(new Uint8Array(bytes), 'a/b.json'));

		expect(error).toBeInstanceOf(InvalidEncodingError);
		expect(error).toMatchObject({ name: 'InvalidEncodingError', path: 'a/b.json' });
	});

	it('should rethrow the original error when decoding fails for another reason', () => {
		const original: RangeError = new RangeError('sem memória');
		const spy: MockInstance<TextDecoder['decode']> = vi
			.spyOn(TextDecoder.prototype, 'decode')
			.mockImplementation(() => {
				throw original;
			});

		const error: unknown = failure(() => decodeUtf8(new Uint8Array(), 'a.json'));
		spy.mockRestore();

		expect(error).toBe(original);
	});
});

describe('InvalidEncodingError', () => {
	it('should be an error carrying the path of the file', () => {
		const error: InvalidEncodingError = new InvalidEncodingError('settings.json');

		expect(error).toBeInstanceOf(Error);
		expect(error.path).toBe('settings.json');
		expect(error.message).toContain('settings.json');
	});
});
