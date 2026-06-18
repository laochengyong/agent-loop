// ============================================================
//  Agent Loop Demo — minimal REACT loop with Bash tool
//  See docs/superpowers/specs/2026-06-18-agent-loop-demo-design.md
// ============================================================

// Load .env into process.env. tsx does NOT do this automatically.
import 'dotenv/config';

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

export function parseReply(reply: string): ParsedAction {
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

// ============== BASH ===========================

export async function execBash(cmd: string): Promise<{ stdout: string; stderr: string; exitCode: number }> {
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

export function formatObservation(r: { stdout: string; stderr: string; exitCode: number }): string {
  return `Observation: stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)} exitCode=${r.exitCode}`;
}

// ============== LLM ============================

async function callLLM(messages: Message[]): Promise<string> {
  const url    = required('MINIMAX_API_URL');
  const apiKey = required('MINIMAX_API_KEY');
  const model  = process.env.MINIMAX_MODEL ?? 'MiniMax-M3';

  // MiniMax M3 用 OpenAI Responses API 格式:字段是 'input'(不是 'messages')。
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify({
      model,
      input: messages.map((m) => ({ role: m.role, content: m.content })),
    }),
  });
  if (!resp.ok) throw new Error(`LLM HTTP ${resp.status}: ${await resp.text()}`);

  const json: Record<string, unknown> = await resp.json();
  const j = json as Record<string, any>;
  // 优先 output_text 短路径;否则走 output[0].content[0].text。
  return (
    j?.output_text ??
    j?.output?.[0]?.content?.[0]?.text ??
    j?.choices?.[0]?.message?.content ??
    (() => { throw new Error('未识别的响应结构: ' + JSON.stringify(json).slice(0, 200)); })()
  );
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`missing env var: ${name}`);
  return v;
}

// ============== THINK / ACT / OBSERVE ==========

async function think(messages: Message[]): Promise<{ reply: string; action: ParsedAction }> {
  const reply = await callLLM(messages);
  const action = parseReply(reply);
  return { reply, action };
}

async function act(action: ParsedAction): Promise<string> {
  if (action.kind === 'finish') return action.payload;
  const result = await execBash(action.payload);
  return formatObservation(result);
}

function observe(messages: Message[], observation: string): void {
  messages.push({ role: 'user', content: observation });
}

// ============== AGENT LOOP =====================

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

  // MAX_TURNS exhausted without a finish. Return the most recent assistant reply
  // as a graceful final answer per spec §8.
  const last = messages[messages.length - 1];
  console.log(`[driver] MAX_TURNS=${MAX_TURNS} reached; returning last assistant reply`);
  return last.content;
}

// ============== LOGGING ========================

function logBlock(phase: 'THINK' | 'OBSERVE', data: object): void {
  const banner = `[${phase}]`.padEnd(10);
  const body = JSON.stringify(data, null, 2).split('\n').join('\n  ');
  console.log(banner + body);
}

// ============== DRIVER =========================

async function runRepl(): Promise<void> {
  console.log('agent-loop REPL — type a task, Ctrl+C to exit');

  const rl = readline.createInterface({
    input:  process.stdin,
    output: process.stdout,
  });

  let closed = false;
  rl.on('close', () => { closed = true; });

  const askAndRun = (): void => {
    if (closed) return;                          // stdin 关闭后停止问问题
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

runRepl().catch((err) => {
  console.error(err);
  process.exit(1);
});