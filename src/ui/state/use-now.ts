import { useEffect, useState } from 'react';

export function useNow(intervalMs: number): Date {
	const [now, setNow] = useState<Date>(() => new Date());

	useEffect(() => {
		const timer: number = window.setInterval((): void => setNow(new Date()), intervalMs);
		return () => window.clearInterval(timer);
	}, [intervalMs]);

	return now;
}
