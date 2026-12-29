import type { LiveUpdate } from './live-feed';

export type LiveWorkerRequest =
	| { type: 'open'; handle: unknown }
	| { type: 'visibility'; visible: boolean }
	| { type: 'refresh' }
	| { type: 'close' };

export interface LiveWorkerResponse {
	type: 'update';
	update: LiveUpdate;
}
