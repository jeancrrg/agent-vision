// Throwaway spike recorder (Phase 0): stores each raw hook payload in .spike/.
// Usage: node record-hook.mjs <HookName> [commandForm]
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [hook = 'unknown', form = 'shell'] = process.argv.slice(2);
const out = join(
	dirname(fileURLToPath(import.meta.url)),
	'.spike',
	process.env.SPIKE_RUN ?? 'manual',
);

try {
	mkdirSync(join(out, 'snapshots'), { recursive: true });
	const raw = readFileSync(0, 'utf8');
	let payload;
	try {
		payload = JSON.parse(raw);
	} catch {
		payload = { unparsed: raw };
	}

	// P-03: keep the agent transcript exactly as it is at SubagentStop time.
	let transcriptAtHook = null;
	const path = payload.agent_transcript_path;
	if (hook === 'SubagentStop' && path) {
		try {
			transcriptAtHook = { bytes: statSync(path).size };
			copyFileSync(path, join(out, 'snapshots', `${payload.agent_id}.jsonl`));
		} catch (error) {
			transcriptAtHook = { error: error.code };
		}
	}

	// P-02: is the agent meta file (toolUseId, parentAgentId) already there at SubagentStart?
	let metaAtStart = null;
	if (hook === 'SubagentStart' && payload.transcript_path) {
		const meta = join(
			payload.transcript_path.replace(/\.jsonl$/, ''),
			'subagents',
			`agent-${payload.agent_id}.meta.json`,
		);
		try {
			metaAtStart = JSON.parse(readFileSync(meta, 'utf8'));
		} catch (error) {
			metaAtStart = { error: error.code ?? 'parse' };
		}
	}

	const record = {
		hook,
		form,
		receivedAt: new Date().toISOString(),
		platform: process.platform,
		projectDirEnv: process.env.CLAUDE_PROJECT_DIR ?? null,
		transcriptAtHook,
		metaAtStart,
		payload,
	};
	writeFileSync(
		join(out, `${Date.now()}-${process.pid}-${hook}-${form}.json`),
		JSON.stringify(record, null, 2),
	);
} catch {
	// A hook must never break the session.
}
process.exit(0);
