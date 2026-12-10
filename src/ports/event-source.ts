export interface EventSource<Event> {
	readonly source: string;
	map(raw: unknown): Event | null;
}
