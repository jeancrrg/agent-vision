import { LINE_LIMIT_BYTES } from '../contract/constants';
import { eventSchema, type AgentVisionEvent } from '../contract/event';
import { CONTRACT_VERSION } from '../contract/version';
import { decodeUtf8 } from './utf8-text';

export interface EventLines {
	events: AgentVisionEvent[];
	rest: Uint8Array;
	invalidLines: number;
	newerVersionLines: number;
}

const LINE_FEED: number = 0x0a;

function isNewerVersion(value: unknown): boolean {
	return (
		typeof value === 'object' &&
		value !== null &&
		'v' in value &&
		typeof value.v === 'number' &&
		value.v > CONTRACT_VERSION
	);
}

export function readEventLines(bytes: Uint8Array): EventLines {
	const events: AgentVisionEvent[] = [];
	let invalidLines: number = 0;
	let newerVersionLines: number = 0;
	let start: number = 0;
	let end: number = bytes.indexOf(LINE_FEED);

	while (end !== -1) {
		const line: Uint8Array = bytes.subarray(start, end);
		start = end + 1;
		end = bytes.indexOf(LINE_FEED, start);
		if (line.length + 1 >= LINE_LIMIT_BYTES) {
			invalidLines += 1;
			continue;
		}
		let value: unknown;
		try {
			const text: string = decodeUtf8(line, '');
			if (text.trim() === '') continue;
			value = JSON.parse(text);
		} catch {
			invalidLines += 1;
			continue;
		}
		if (isNewerVersion(value)) {
			newerVersionLines += 1;
			continue;
		}
		const parsed: ReturnType<typeof eventSchema.safeParse> = eventSchema.safeParse(value);
		if (parsed.success) events.push(parsed.data);
		else invalidLines += 1;
	}

	const rest: Uint8Array = bytes.slice(start, start + LINE_LIMIT_BYTES - 1);
	return { events, rest, invalidLines, newerVersionLines };
}
