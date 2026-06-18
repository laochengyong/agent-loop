# agent-loop-demo

Minimal REACT agent loop (Think → Act → Observe) with one Bash tool, for learning how agent loops work internally.

## Requirements

- Node.js >= 20 (for built-in `fetch` and `node:readline`)
- A MiniMax M3 API key and endpoint

## Install and run

```bash
npm install
cp .env.example .env
# edit .env: fill MINIMAX_API_KEY and MINIMAX_API_URL
npm start
```

> Note: `agent-loop.ts` does `import 'dotenv/config'` on line 6 to load `.env` into `process.env`. Unlike Next.js / Vite, **`tsx` does not auto-load `.env`** — without this import you'd get `missing env var` errors even with `.env` filled.

You'll see:

```
agent-loop REPL — type a task, Ctrl+C to exit
you>
```

Type a task, press Enter. The loop will print a banner per turn, showing the Think → Act → Observe phases, then the final answer. Type Ctrl+C to quit.

## What it does (3 phases)

| Phase    | Function   | What happens                                                                 |
|----------|------------|------------------------------------------------------------------------------|
| THINK    | `think()`  | Calls MiniMax M3 with the current messages, parses the reply for an action.  |
| ACT      | `act()`    | Runs Bash (or returns the final answer on `finish`).                         |
| OBSERVE  | `observe()`| Pushes the Bash result back into messages as a user-role observation.        |

The loop runs in `agentLoop(task)`. The REPL (`runRepl`) just reads input, calls `agentLoop`, prints the return value.

## Manual smoke tests

In the REPL, try these and verify the expected number of `[TURN N]` blocks:

| Input task                              | Expected turns | Why                                          |
|-----------------------------------------|---------------:|----------------------------------------------|
| `echo 1+1 等于几?`                       |              1 | Pure Q&A — model finishes directly, no bash. |
| `pwd`                                   |              1 | Same — `pwd` is conversational here.         |
| `ls -la` then `总结一下` (two turns)    |              2 | First turn bash, second turn finish.         |
| `cat /不存在的文件`                       |           1+  | Bash returns stderr; model retries or finishes. |

## Architecture in one file

`agent-loop.ts` (~200 lines) is organized into banner-separated blocks:

```
// ============== TYPES & CONSTANTS ==============
// ============== PARSER =========================
// ============== BASH ===========================
// ============== LLM ============================
// ============== THINK / ACT / OBSERVE ==========
// ============== AGENT LOOP =====================
// ============== LOGGING ========================
// ============== DRIVER =========================
```

Read top-to-bottom. The driver (`runRepl`) at the bottom is the `npm start` entry point — it's intentionally thin: it just calls `agentLoop(task)` and prints the result.

## Design

See [`docs/superpowers/specs/2026-06-18-agent-loop-demo-design.md`](./docs/superpowers/specs/2026-06-18-agent-loop-demo-design.md).