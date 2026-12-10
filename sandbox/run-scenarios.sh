#!/usr/bin/env bash
# Phase 0 scenarios. Usage: ./run-scenarios.sh [s1 s2 ...]   (Windows: Git Bash)
cd "$(dirname "$0")"
unset ANTHROPIC_API_KEY CLAUDECODE CLAUDE_CODE_ENTRYPOINT CLAUDE_CODE_SESSION_ID CLAUDE_CODE_CHILD_SESSION
node make-settings.mjs

run() {
  SPIKE_RUN="$1" ${EXEC:-} claude -p "$2" --setting-sources project --strict-mcp-config     --model haiku --allowedTools "Agent" "Read" "Bash(sleep:*)" "Bash(node wait.mjs)" --output-format json < /dev/null
}

s1() { run s1 "Use the alpha agent to read data.txt and report the first line."; }
s2() { run s2 "In a single message, launch alpha, beta and gamma in parallel (foreground). Each reads data.txt and reports one line."; }
s3() { run s3 "Launch the alpha agent with run_in_background=true to run 'sleep 10' and then say done. Do not wait with tools; answer 'launched'. When it finishes, report its answer."; }
s4() { run s4 "Use the beta agent. Tell beta it must delegate to the gamma agent the reading of data.txt, then report what gamma said."; }
s5() {
  # `exec` makes $! the claude process itself, so the kill is a real interruption.
  (EXEC=exec; run s5 "Use the alpha agent to run the command 'node wait.mjs' in the foreground and then say done.") & pid=$!
  sleep 35; kill -9 "$pid"; wait "$pid" 2>/dev/null
  echo "s5: killed after 35s"
  sleep 75 # past the end of wait.mjs: no further event may show up
}

for s in ${@:-s1 s2 s3 s4 s5}; do echo "== $s"; rm -rf ".spike/$s"; $s; echo; done
