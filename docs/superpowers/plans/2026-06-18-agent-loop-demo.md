# Agent Loop Demo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single-file TypeScript REPL that runs a REACT agent loop (Think → Act → Observe) with one Bash tool, calling MiniMax M3 via raw HTTP, for learning how agent loops work internally.

**Architecture:** One file `agent-loop.ts` (~200 lines). Three top-level functions (`think`, `act`, `observe`) match REACT vocabulary. `agentLoop` runs the loop. `runRepl` at the bottom is the `npm start` entry point. Banner-separated logging per phase. REACT text prompting (not function calling) — Bash is "registered" by editing system prompt + parser + `act()` together.

**Tech Stack:** TypeScript + Node.js >= 20, `tsx` (no build step), `node:readline`, `node:child_process`, native `fetch`. **No runtime deps, no test framework, no OpenAI/Anthropic SDK** — explicit per spec §1.

**Spec:** [`docs/superpowers/specs/2026-06-18-agent-loop-demo-design.md`](../specs/2026-06-18-agent-loop-demo-design.md)

**Note on tests:** Spec §1 explicitly opts out of unit tests. Each task ends with a **manual verification** step (run a command, observe output). Engineer should NOT add a test framework.

---

## File Structure

```
agent-loop/
├── agent-loop.ts            # single source file, ~200 lines, all logic
├── package.json             # devDeps only: tsx, typescript, @types/node
├── tsconfig.json            # strict, ES2022, NodeNext
├── .env.example             # template for required env vars
├── .gitignore               # node_modules/, .env, *.log
└── README.md                # usage + smoke tests
```

All code lives in `agent-loop.ts`, organized into named blocks separated by banner comments:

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

Tasks add/replace blocks in this order. Single file = each task shows the exact diff (before/after or "replace function X with").

---

## Task 1: Bootstrap project

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.env.example`
- Create: `.gitignore`

- [ ] **Step 1: Create `package.json`**

Write `agent-loop/package.json`:

```json
{
  "name": "agent-loop-demo",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "description": "Minimal REACT agent loop with Bash tool, for learning agent loop internals.",
  "scripts": {
    "start": "tsx agent-loop.ts"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "tsx": "^4.0.0",
    "typescript": "^5.4.0"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

Write `agent-loop/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "noEmit": true
  },
  "include": ["agent-loop.ts"]
}
```

- [ ] **Step 3: Create `.env.example`**

Write `agent-loop/.env.example`:

```bash
MINIMAX_API_KEY=sk-replace-me
MINIMAX_API_URL=https://replace-me.example.com/v1/chat/completions
MINIMAX_MODEL=MiniMax-M3
MAX_TURNS=20
```

- [ ] **Step 4: Create `.gitignore`**

Write `agent-loop/.gitignore`:

```
node_modules/
.env
*.log
.DS_Store
```

- [ ] **Step 5: Install dependencies**

Run:
```bash
cd agent-loop
npm install
```

Expected: `node_modules/` created, `package-lock.json` written, no errors.

- [ ] **Step 6: Verify tsx works**

Run:
```bash
npx tsx -e "console.log('tsx OK')"
```

Expected output: `tsx OK`

- [ ] **Step 7: Commit**

```bash
cd agent-loop
git add package.json package-lock.json tsconfig.json .env.example .gitignore
git commit -m "chore: bootstrap agent-loop-demo project (package.json, tsconfig, env)"
```

---

## Task 2: Create agent-loop.ts skeleton with types and constants

**Files:**
- Create: `agent-loop.ts`

- [ ] **Step 1: Write the skeleton file**

Write `agent-loop/agent-loop.ts` with all type definitions, the REACT system prompt, and empty function bodies. Banner comments mark each block. Function bodies are stubs (return safe defaults) so the file compiles. Subsequent tasks replace stubs with real implementations.

```typescript
// ============================================================
//  Agent Loop Demo — minimal REACT loop with Bash tool
//  See docs/superpowers/specs/2026-06-18-agent-loop-demo-design.md
// ============================================================

import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import * as readline from 'node:readline';

const execAsync = promisify(exec);

// ============== TYPES & CONSTANTS ==============

type Role = 'system' | 'user' | 'assistant';

interface Message {
  role: Role;
  content: string;
}

type ParsedAction =
  | { kind: 'bash';   payload: string }
  | { kind: 'finish'; payload: string };

const REACT_SYSTEM_PROMPT = `你是一个 agent。用以下循环解决用户的问题:
1. Thought: 思考下一步该做什么
2. Action: 选择动作 —— 只能是 \`bash\` 或 \`finish\`
3. Action Input: bash 命令 / 最终答案

严格按格式输出(每行一个字段):
Thought: <reasoning>
Action: <bash|finish>
Action Input: <command | final answer>

每次执行 bash 后,你会收到一条 Observation:
Observation: stdout=<...> stderr=<...> exitCode=<N>

继续直到可以 finish。`;

const MAX_TURNS = Number(process.env.MAX_TURNS ?? '20');

// ============== PARSER =========================

function parseReply(reply: string): ParsedAction {
  // STUB — replaced in Task 3
  return { kind: 'finish', payload: reply };
}

// ============== BASH ===========================

async function execBash(cmd: string): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  // STUB — replaced in Task 4
  return { stdout: '', stderr: 'execBash not implemented', exitCode: 1 };
}

function formatObservation(r: { stdout: string; stderr: string; exitCode: number }): string {
  return `Observation: stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)} exitCode=${r.exitCode}`;
}

// ============== LLM ============================

async function callLLM(messages: Message[]): Promise<string> {
  // STUB — replaced in Task 5
  throw new Error('callLLM not implemented — fill in MiniMax endpoint in Task 5');
}

// ============== THINK / ACT / OBSERVE ==========

async function think(messages: Message[]): Promise<{ reply: string; action: ParsedAction }> {
  // STUB — replaced in Task 6
  throw new Error('think not implemented');
}

async function act(action: ParsedAction): Promise<string> {
  // STUB — replaced in Task 6
  throw new Error('act not implemented');
}

function observe(messages: Message[], observation: string): void {
  // STUB — replaced in Task 6
  messages.push({ role: 'user', content: observation });
}

// ============== AGENT LOOP =====================

async function agentLoop(task: string): Promise<string> {
  // STUB — replaced in Task 7
  throw new Error('agentLoop not implemented');
}

// ============== LOGGING ========================

function logBlock(phase: 'THINK' | 'OBSERVE', data: object): void {
  const banner = `[${phase}]`.padEnd(10);
  const body = JSON.stringify(data, null, 2).split('\n').join('\n  ');
  console.log(banner + body);
}

// ============== DRIVER =========================

async function runRepl(): Promise<void> {
  // STUB — replaced in Task 8
  console.log('runRepl not implemented');
}

runRepl().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

- [ ] **Step 2: Verify the skeleton compiles**

Run:
```bash
cd agent-loop
npx tsc --noEmit
```

Expected: no errors. (All function bodies are stubs that return safe values or throw.)

- [ ] **Step 3: Verify `npm start` runs (stub behavior)**

Run:
```bash
cd agent-loop
timeout 3 npm start 2>&1 || true
```

Expected output ends with `runRepl not implemented` (because driver stub prints that). The `timeout` ensures we don't hang.

- [ ] **Step 4: Commit**

```bash
cd agent-loop
git add agent-loop.ts
git commit -m "feat: scaffold agent-loop.ts with types, constants, and stub functions"
```

---

## Task 3: Implement REACT parser

**Files:**
- Modify: `agent-loop.ts` (replace `parseReply` function body)

- [ ] **Step 1: Replace the `parseReply` stub**

In `agent-loop.ts`, find the `// ============== PARSER =========================` block. Replace the entire `parseReply` function with:

```typescript
function parseReply(reply: string): ParsedAction {
  const thoughtMatch = reply.match(/^Thought:\s*([\s\S]*?)\s*$/m);
  const actionMatch  = reply.match(/^Action:\s*(\w+)\s*$/m);
  const inputMatch   = reply.match(/^Action Input:\s*([\s\S]+?)$/m);

  if (!actionMatch || !inputMatch) {
    // Fallback: model didn't follow format. Treat whole reply as the final answer.
    return { kind: 'finish', payload: reply.trim() };
  }

  const action = actionMatch[1].toLowerCase().trim();
  const payload = inputMatch[1].trim();

  if (action === 'bash' || action === 'finish') {
    return { kind: action, payload };
  }

  // Unknown action → fallback to finish with the raw reply
  return { kind: 'finish', payload: reply.trim() };
}
```

- [ ] **Step 2: Verify the parser works on sample inputs (manual)**

Create a temporary test file `agent-loop/parser-check.ts`:

```typescript
import { parseReply } from './agent-loop.js';

const cases: Array<{ name: string; input: string; expected: ParsedAction }> = [
  {
    name: 'well-formed bash',
    input: 'Thought: list files\nAction: bash\nAction Input: ls -la',
    expected: { kind: 'bash', payload: 'ls -la' },
  },
  {
    name: 'well-formed finish',
    input: 'Thought: done\nAction: finish\nAction Input: 7 ts files found',
    expected: { kind: 'finish', payload: '7 ts files found' },
  },
  {
    name: 'unparseable reply',
    input: 'I think the answer is 42',
    expected: { kind: 'finish', payload: 'I think the answer is 42' },
  },
  {
    name: 'unknown action',
    input: 'Thought: x\nAction: dance\nAction Input: twist',
    expected: { kind: 'finish', payload: 'Thought: x\nAction: dance\nAction Input: twist' },
  },
];

let failed = 0;
for (const c of cases) {
  const got = parseReply(c.input);
  const ok = JSON.stringify(got) === JSON.stringify(c.expected);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name}`);
  if (!ok) {
    console.log('  expected:', JSON.stringify(c.expected));
    console.log('  got:     ', JSON.stringify(got));
    failed++;
  }
}
process.exit(failed > 0 ? 1 : 0);
```

Run:
```bash
cd agent-loop
npx tsx parser-check.ts
```

Expected output: 4 lines, all `PASS`.

- [ ] **Step 3: Clean up the test file**

```bash
cd agent-loop
rm parser-check.ts
```

- [ ] **Step 4: Commit**

```bash
cd agent-loop
git add agent-loop.ts
git commit -m "feat: implement REACT reply parser with fallback for malformed output"
```

---

## Task 4: Implement Bash execution

**Files:**
- Modify: `agent-loop.ts` (replace `execBash` function body)

- [ ] **Step 1: Replace the `execBash` stub**

In `agent-loop.ts`, find the `// ============== BASH ===========================` block. Replace the entire `execBash` function with:

```typescript
async function execBash(cmd: string): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  try {
    const { stdout, stderr } = await execAsync(cmd, {
      timeout: 30_000,
      maxBuffer: 1024 * 1024,
    });
    return { stdout, stderr, exitCode: 0 };
  } catch (err: any) {
    // exec rejects on non-zero exit but stdout/stderr are still populated
    return {
      stdout: err.stdout ?? '',
      stderr: err.stderr ?? String(err.message ?? err),
      exitCode: typeof err.code === 'number' ? err.code : 1,
    };
  }
}
```

- [ ] **Step 2: Verify Bash works (manual)**

Create a temporary check file `agent-loop/bash-check.ts`:

```typescript
import { execBash, formatObservation } from './agent-loop.js';

async function main() {
  const ok = await execBash('echo hello');
  console.log('echo test:', JSON.stringify(ok));

  const missing = await execBash('cat /nonexistent/path/abcxyz 2>&1 || true');
  console.log('cat missing (forced ok):', JSON.stringify(missing));

  const failing = await execBash('exit 7');
  console.log('exit 7:', JSON.stringify(failing));

  console.log('formatted:', formatObservation(ok));
}

main().catch((e) => { console.error(e); process.exit(1); });
```

Run:
```bash
cd agent-loop
npx tsx bash-check.ts
```

Expected output (3 lines + formatted line):
```
echo test: {"stdout":"hello\n","stderr":"","exitCode":0}
cat missing (forced ok): {"stdout":"","stderr":"cat: /nonexistent/path/abcxyz: No such file or directory\n","exitCode":1}
exit 7: {"stdout":"","stderr":"","exitCode":7}
formatted: Observation: stdout="hello\n" stderr="" exitCode=0
```

- [ ] **Step 3: Clean up the check file**

```bash
cd agent-loop
rm bash-check.ts
```

- [ ] **Step 4: Commit**

```bash
cd agent-loop
git add agent-loop.ts
git commit -m "feat: implement execBash with 30s timeout and error capture"
```

---

## Task 5: Implement LLM call (with TODO for MiniMax endpoint)

**Files:**
- Modify: `agent-loop.ts` (replace `callLLM` function body)

- [ ] **Step 1: Replace the `callLLM` stub**

In `agent-loop.ts`, find the `// ============== LLM ============================` block. Replace the entire `callLLM` function with:

```typescript
async function callLLM(messages: Message[]): Promise<string> {
  const url    = required('MINIMAX_API_URL');
  const apiKey = required('MINIMAX_API_KEY');
  const model  = process.env.MINIMAX_MODEL ?? 'MiniMax-M3';

  // TODO: 填入 MiniMax M3 实际请求字段(可能与下面不同)
  // 当前使用 OpenAI 风格的 schema 作为占位;按 MiniMax 文档调整。
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify({ model, messages, max_tokens: 2048, temperature: 0.2 }),
  });
  if (!resp.ok) throw new Error(`LLM HTTP ${resp.status}: ${await resp.text()}`);

  const json: any = await resp.json();
  // TODO: 按 MiniMax M3 实际响应字段调整。下面的链按"最常见的几种命名"依次尝试。
  return (
    json?.choices?.[0]?.message?.content ??
    json?.reply ??
    json?.content ??
    (() => { throw new Error('未识别的响应结构: ' + JSON.stringify(json).slice(0, 200)); })()
  );
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`missing env var: ${name}`);
  return v;
}
```

- [ ] **Step 2: Verify it compiles (skip live API call)**

Run:
```bash
cd agent-loop
npx tsc --noEmit
```

Expected: no compile errors.

- [ ] **Step 3: Commit**

```bash
cd agent-loop
git add agent-loop.ts
git commit -m "feat: implement callLLM with env-based config and TODO markers for MiniMax endpoint"
```

- [ ] **Step 4: User fills in MiniMax endpoint (BLOCKER for end-to-end test)**

This task has a known open item from spec §12. Before Tasks 6-8 can be end-to-end verified, the user must:

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Edit `.env` and fill in real values:
   - `MINIMAX_API_KEY` = your key
   - `MINIMAX_API_URL` = the exact MiniMax M3 chat completions endpoint (check MiniMax docs)
   - `MINIMAX_MODEL` = `MiniMax-M3` (or as documented)
3. If the response field is NOT `choices[0].message.content`, edit `callLLM` to match.

Once filled, the loop will actually call MiniMax. Until then, Tasks 6-8 only have stub verification.

---

## Task 6: Implement think / act / observe

**Files:**
- Modify: `agent-loop.ts` (replace three function bodies)

- [ ] **Step 1: Replace the `think` stub**

Find the `// ============== THINK / ACT / OBSERVE ==========` block. Replace `think`:

```typescript
async function think(messages: Message[]): Promise<{ reply: string; action: ParsedAction }> {
  const reply = await callLLM(messages);
  const action = parseReply(reply);
  return { reply, action };
}
```

- [ ] **Step 2: Replace the `act` stub**

Replace `act`:

```typescript
async function act(action: ParsedAction): Promise<string> {
  if (action.kind === 'finish') return action.payload;
  const result = await execBash(action.payload);
  return formatObservation(result);
}
```

- [ ] **Step 3: Replace the `observe` stub**

Replace `observe`:

```typescript
function observe(messages: Message[], observation: string): void {
  messages.push({ role: 'user', content: observation });
}
```

- [ ] **Step 4: Verify it compiles**

Run:
```bash
cd agent-loop
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
cd agent-loop
git add agent-loop.ts
git commit -m "feat: implement think / act / observe (REACT three-phase functions)"
```

---

## Task 7: Implement main loop with logging

**Files:**
- Modify: `agent-loop.ts` (replace `agentLoop` function body)

- [ ] **Step 1: Replace the `agentLoop` stub**

Find the `// ============== AGENT LOOP =====================` block. Replace `agentLoop`:

```typescript
async function agentLoop(task: string): Promise<string> {
  const messages: Message[] = [
    { role: 'system', content: REACT_SYSTEM_PROMPT },
    { role: 'user',   content: task },
  ];

  let turn = 0;
  while (turn < MAX_TURNS) {
    turn++;
    console.log(`\n─── [TURN ${turn}] ─────────────────────────────────`);

    // ── THINK ──
    const { reply, action } = await think(messages);
    messages.push({ role: 'assistant', content: reply });
    logBlock('THINK', { msgLen: `${messages.length - 1} → ${messages.length}`, reply, parsed: action });

    // ── ACT ──
    if (action.kind === 'finish') {
      console.log('[ACT]     finish → 返回最终答案');
      return action.payload;
    }
    console.log(`[ACT]     running: ${action.payload}`);
    const observation = await act(action);

    // ── OBSERVE ──
    logBlock('OBSERVE', { msgLen: `${messages.length} → ${messages.length + 1}`, observation });
    observe(messages, observation);
  }

  throw new Error(`exceeded MAX_TURNS=${MAX_TURNS}; aborting`);
}
```

- [ ] **Step 2: Verify it compiles**

Run:
```bash
cd agent-loop
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd agent-loop
git add agent-loop.ts
git commit -m "feat: implement agentLoop with banner logging and MAX_TURNS guard"
```

---

## Task 8: Implement driver (runRepl)

**Files:**
- Modify: `agent-loop.ts` (replace `runRepl` function body)

- [ ] **Step 1: Replace the `runRepl` stub**

Find the `// ============== DRIVER =========================` block. Replace `runRepl`:

```typescript
async function runRepl(): Promise<void> {
  console.log('agent-loop REPL — type a task, Ctrl+C to exit');

  const rl = readline.createInterface({
    input:  process.stdin,
    output: process.stdout,
  });

  const askAndRun = (): void => {
    rl.question('you> ', async (raw) => {
      const task = raw.trim();

      if (task) {
        try {
          const answer = await agentLoop(task);
          console.log(`\n最终答案: ${answer}\n`);
        } catch (err: any) {
          console.error(`[driver] error: ${err?.message ?? err}`);
        }
      }

      askAndRun();
    });
  };

  askAndRun();
}
```

- [ ] **Step 2: Verify it compiles**

Run:
```bash
cd agent-loop
npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 3: Smoke-test REPL prompt appears (no API needed)**

Run:
```bash
cd agent-loop
echo "" | timeout 3 npm start 2>&1 || true
```

Expected output ends with `you> ` (empty input triggers the loop, which throws `exceeded MAX_TURNS` because LLM stub throws, which is caught and printed as `[driver] error:`). What we're verifying here is that the banner shows and `you> ` appears.

If `MINIMAX_API_KEY` is set, an empty prompt returns to `you>` (no error). If unset, you'll see `[driver] error: missing env var: MINIMAX_API_KEY` followed by another `you>` — that's also fine.

- [ ] **Step 4: Commit**

```bash
cd agent-loop
git add agent-loop.ts
git commit -m "feat: implement runRepl driver with banner, you> prompt, and error capture"
```

---

## Task 9: Write README

**Files:**
- Create: `README.md`

- [ ] **Step 1: Write README**

Write `agent-loop/README.md`:

```markdown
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
```

- [ ] **Step 2: Commit**

```bash
cd agent-loop
git add README.md
git commit -m "docs: add README with install, usage, smoke tests, and architecture map"
```

---

## Task 10: Final end-to-end smoke (requires MiniMax API key)

**Files:** none — verification only.

- [ ] **Step 1: Confirm `.env` is configured**

Run:
```bash
cd agent-loop
test -f .env && echo "env file present" || echo "env file MISSING — go back to Task 5 step 4"
grep -q "^MINIMAX_API_KEY=sk-" .env && echo "key filled" || echo "MINIMAX_API_KEY missing or still placeholder"
```

Expected: both lines say "present" / "filled". If not, fill `.env` now.

- [ ] **Step 2: Run the four smoke tests from spec §9**

Run:
```bash
cd agent-loop
npm start
```

In the REPL, run each test from spec §9 and verify:

| Input task                          | Expected                            |
|-------------------------------------|-------------------------------------|
| `echo 1+1 等于几?`                  | 1 turn, ends with `最终答案: 2` (or similar) |
| `pwd`                               | 1 turn, finishes with pwd path      |
| `ls -la` then `总结一下`            | 2 turns: bash + finish              |
| `cat /不存在的文件`                  | 1+ turns; bash stderr visible in OBSERVE |

Expected: each test shows a banner block per turn, model prints Thought/Action/Action Input, the bash command executes, the observation appears, and the loop terminates with a `最终答案: ...` line.

- [ ] **Step 3: If any test fails**

- If parser can't read model output: model didn't follow REACT format — adjust REACT_SYSTEM_PROMPT wording.
- If `callLLM` returns empty / wrong field: edit the response extraction chain in `callLLM` per MiniMax docs.
- If loop runs forever: check `MAX_TURNS` is set; loop should throw after 20 turns.

- [ ] **Step 4: Final commit if any adjustments were needed**

```bash
cd agent-loop
git add -A
git diff --cached --quiet || git commit -m "fix: end-to-end smoke adjustments"
```

---

## Self-Review

**Spec coverage check:**

| Spec section | Covered by task |
|--------------|-----------------|
| §3.1 three top-level functions | Task 6 |
| §3.2 main loop body           | Task 7 |
| §3.3 driver `runRepl`         | Task 8 |
| §4.1 REACT system prompt      | Task 2 (constant) |
| §4.2-4.3 parser + ParsedAction| Tasks 2 (type), 3 (impl) |
| §5 callLLM                    | Task 5 |
| §6 execBash + formatObservation| Tasks 2 (formatObs stub), 4 (execBash impl) |
| §7 banner logging + logBlock  | Task 2 (logBlock), 7 (used in agentLoop) |
| §8 error handling             | Task 7 (MAX_TURNS), Task 8 (try/catch in driver) |
| §9 smoke tests                | Task 10 |
| §10 project structure         | Tasks 1, 9 |
| §11 Getting Started           | Tasks 1, 9 (README), 10 (.env check) |
| §12 Open Items                | Task 5 step 4 (user fills MiniMax endpoint) |

**Type consistency check:** `ParsedAction`, `Message`, `Role` defined in Task 2, used identically in Tasks 3-8. `execBash` return type used by `formatObservation` matches. `think` returns `{ reply, action }`, used identically in `agentLoop`. ✓

**Placeholder scan:** Task 5 has explicit `TODO:` comments for MiniMax endpoint fields — these are documented Open Items from spec §12, not untracked placeholders. All other code blocks are complete. ✓
