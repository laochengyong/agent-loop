# Agent Loop Demo — Design Spec

**Date:** 2026-06-18
**Status:** Draft (awaiting user review)
**Location:** `ai/agent-loop/`
**Goal:** 一个单文件 TypeScript 程序(~150 行),演示 REACT agent loop(Think → Act → Observe),带唯一一个工具:Bash。目的:理解 agent loop 的内部原理。

---

## 1. Non-Goals(YAGNI)

明确**不**做的事,避免范围蔓延:

- 不引入 OpenAI SDK / Anthropic SDK —— 裸 `fetch`
- 不使用原生 function-calling / tool_use —— 用 REACT 文本提示
- 不做流式输出、不做重试、不做并发、不做上下文压缩
- 不做单元测试 —— 手工冒烟即可
- 工具只有 Bash,不做 Read/Write/Edit/Glob 等

---

## 2. Stack

- **语言/运行时:** TypeScript + Node.js >= 20(使用内置 `fetch` 和 `readline/promises`)
- **HTTP:** 裸 `fetch`,直接调用 MiniMax M3 API
- **Bash:** `child_process.exec`
- **REPL:** `node:readline/promises`

无运行时依赖,只有 `typescript` / `@types/node` 是 devDependency。

---

## 3. 架构

### 3.1 三个顶层函数(词汇对齐 REACT)

代码里只出现 3 个语义函数,函数名直接读出 REACT 三阶段:

```typescript
// ============================================================
//  THINK  把当前 messages 送给模型,得到回复,解析出动作
// ============================================================
async function think(messages: Message[]): Promise<{ reply: string; action: ParsedAction }> {
  const reply = await callLLM(messages);
  const action = parseReply(reply);
  return { reply, action };
}

// ============================================================
//  ACT  执行模型选定的动作(目前只支持 bash 和 finish)
// ============================================================
async function act(action: ParsedAction): Promise<string> {
  if (action.kind === 'finish') return action.payload;
  const result = await execBash(action.payload);
  return formatObservation(result);   // "stdout=... stderr=... exitCode=N"
}

// ============================================================
//  OBSERVE  把动作结果作为 user 消息塞回 messages(REACT 论文做法)
// ============================================================
function observe(messages: Message[], observation: string): void {
  messages.push({ role: 'user', content: observation });
}
```

### 3.2 主循环(读起来像一段话)

`think / act / observe` 三个函数本身**只做事不打印**;日志集中在 `agentLoop` 顶层,确保每阶段一块、不混线。

```typescript
async function agentLoop(task: string): Promise<string> {
  const messages: Message[] = [
    { role: 'system', content: REACT_SYSTEM_PROMPT },
    { role: 'user',   content: task },
  ];

  let turn = 0;
  while (true) {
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
}
```

### 3.3 调用边界(Caller Boundary)—— 谁来调 `agentLoop`?

`agentLoop(task: string): Promise<string>` 是一个**纯函数**:
- **输入**:任务字符串
- **输出**:最终答案字符串(或者 throw)
- **不知道**:REPL、不知道 stdin/stdout、不关心谁在调它

REPL 只是 `agentLoop` 的一个**驱动(driver)**——不是唯一的、也不是特殊的。任何 TypeScript 代码都可以调它:

```typescript
// 从 REPL 调用(本项目实际场景)
const answer = await agentLoop("列出所有 ts 文件");

// 从测试调用
const answer = await agentLoop("echo hello");
assert(answer.includes("hello"));

// 从另一个 agent 调用(嵌套场景)
const subAnswer = await agentLoop("查找最近的 PR");
```

**"loop 是纯函数、driver 是薄壳"是 agent loop 可复用的关键** —— REPL 只是入口,不是 loop 的一部分。loop 本身不打印 REPL 提示符、不读 readline。loop 内部打印的步骤日志(给学习者看)不属于 "driver 职责",而是 "loop 可观测性",所以保留在 loop 里。

为明确这条边界,代码层面的划分是:

| 职责 | 在哪里 |
|------|--------|
| `agentLoop` / `think` / `act` / `observe` / `callLLM` / `execBash` | loop 逻辑 |
| `repl.ts`(假设拆分)里的 readline 循环 + banner + 提示符 | driver |

(本项目只有 `agent-loop.ts` 一个文件,所以 driver 的 readline 循环和 loop 在同一文件内,但用注释 `// ========== DRIVER ==========` 隔开,方便阅读时一眼看出边界。)

### 3.4 REPL 状态机与输出归属(谁打哪一行)

**这是用户最容易混的地方:** REPL 输出里的每一行,要么是 **driver 打的**,要么是 **loop 打的**。下表把每个输出标清楚:

| 输出 | 谁打的 | 何时 |
|------|--------|------|
| `agent-loop REPL — type a task, Ctrl+C to exit` | **driver** | 启动时一次 |
| `you> ` | **driver** | 等待输入时 |
| `─── [TURN N] ──` | **loop** | 每个 turn 开始 |
| `[THINK] msgLen ...` | **loop** | THINK 阶段 |
| `[ACT] running: <cmd>` | **loop** | ACT 阶段(非 finish) |
| `[ACT] finish → 返回最终答案` | **loop** | ACT 阶段(finish) |
| `[OBSERVE] msgLen ...` | **loop** | OBSERVE 阶段 |
| `最终答案: <text>` | **driver**(打印 loop 的返回值) | loop 返回后 |
| 空行 | **driver** | loop 返回后 |

**driver 状态机:**

```
START
  ↓
打印 banner
  ↓
打印 "you> "
  ↓
读一行 → task
  ↓
[task 非空?]── no → 回到 "you> "
  ↓ yes
answer = await agentLoop(task)        ← loop 内部打印所有 [THINK]/[ACT]/[OBSERVE]
  ↓
打印 "最终答案: " + answer
  ↓
回到 "you> "
```

**带归属标注的完整 REPL 会话示例:**

```
[driver] agent-loop REPL — type a task, Ctrl+C to exit
[driver] you> 列出当前目录所有 ts 文件
[loop]   ─── [TURN 1] ─────────────────────────────────
[loop]   [THINK]   msgLen 2 → 3
[loop]     reply:
[loop]       Thought: 用户想知道当前目录的 .ts 文件
[loop]       Action:   bash
[loop]       Action Input: ls *.ts
[loop]     parsed: action=bash  cmd="ls *.ts"
[loop]   [ACT]     running: ls *.ts
[loop]   [OBSERVE] msgLen 3 → 4
[loop]     stdout: "agent-loop.ts\n"
[loop]     stderr: ""
[loop]     exit:   0
[loop]   ─── [TURN 2] ─────────────────────────────────
[loop]   [THINK]   msgLen 4 → 5
[loop]     reply:
[loop]       Thought: 找到了 agent-loop.ts,可以回答了
[loop]       Action:   finish
[loop]       Action Input: 当前目录有 1 个 ts 文件:agent-loop.ts
[loop]     parsed: action=finish
[loop]   [ACT]     finish → 返回最终答案
[driver] 最终答案: 当前目录有 1 个 ts 文件:agent-loop.ts
[driver] you>
```

**一句话总结边界:**
- driver 负责"对话"(`you> ` / banner / `最终答案:`)
- loop 负责"思考"(所有 `[THINK]/[ACT]/[OBSERVE]` 块)
- `agentLoop` 的**返回值** = 最终答案(由 driver 打印)
- `agentLoop` 内部不打印 `最终答案:`,也不打印 `you>`

### 3.5 关键方法:Driver `runRepl()` —— `npm start` 的入口

整个程序的入口是 `runRepl()`。`npm start` → `tsx agent-loop.ts` → 文件最底部的 `runRepl()` 调用。

```typescript
// ============================================================
//  DRIVER  REPL 入口 —— `npm start` 实际启动的就是这个函数
// ============================================================
async function runRepl() {
  console.log('agent-loop REPL — type a task, Ctrl+C to exit');

  const rl = readline.createInterface({
    input:  process.stdin,
    output: process.stdout,
  });

  const askAndRun = () => {
    rl.question('you> ', async (raw) => {
      const task = raw.trim();

      if (task) {                                          // 空行直接回到 you>
        try {
          const answer = await agentLoop(task);            // ← 唯一调 loop 的地方
          console.log(`\n最终答案: ${answer}\n`);           // ← driver 打的
        } catch (err: any) {
          console.error(`[driver] error: ${err.message ?? err}`);
        }
      }

      askAndRun();                                         // 永远循环
    });
  };

  askAndRun();
}

runRepl().catch((err) => {                                  // 文件最底部,程序真正入口
  console.error(err);
  process.exit(1);
});
```

**`runRepl` 的 4 件事** —— 不多不少:

1. 打印 banner
2. 打印 `you> `
3. 读一行 → 调 `agentLoop(task)` → 打印 `最终答案: <answer>`
4. 回到第 2 步

**`runRepl` 不知道的事** —— 这是它"薄"的体现:

- 不知道 LLM / MiniMax / HTTP(只调 `agentLoop`)
- 不知道 Bash / tools(loop 自己处理)
- 不知道 messages 数组(loop 内部状态)
- 不知道 turn / think / act / observe(loop 内部步骤)

**Ctrl+C 退出**:readline 默认行为,触发 `process.exit`。

**空行处理**:`trim() === ''` → 不调 `agentLoop`,直接重新打印 `you>`,避免发空请求浪费 token。

---

## 4. REACT 提示与解析

### 4.1 System prompt(写死在代码里)

```
你是一个 agent。用以下循环解决用户的问题:
1. Thought: 思考下一步该做什么
2. Action: 选择动作 —— 只能是 `bash` 或 `finish`
3. Action Input: bash 命令 / 最终答案

严格按格式输出(每行一个字段):
Thought: <reasoning>
Action: <bash|finish>
Action Input: <command | final answer>

每次执行 bash 后,你会收到一条 Observation:
Observation: stdout=<...> stderr=<...> exitCode=<N>

继续直到可以 finish。
```

### 4.2 解析器

- 正则提取 `Thought: ... Action: ... Action Input: ...`
- 解析失败 → fallback:整段 reply 当作 `finish` 的最终答案返回

### 4.3 ParsedAction 类型

```typescript
type ParsedAction =
  | { kind: 'bash';   payload: string }
  | { kind: 'finish'; payload: string };
```

---

## 5. MiniMax HTTP 调用

`callLLM` 是一个独立函数,所有 fetch 细节都集中在这里:

```typescript
async function callLLM(messages: Message[]): Promise<string> {
  const url     = process.env.MINIMAX_API_URL!;
  const apiKey  = process.env.MINIMAX_API_KEY!;
  const model   = process.env.MINIMAX_MODEL ?? 'MiniMax-M3';

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify({
      // ⚠️ 待用户确认:以下字段名按 MiniMax M3 实际 API 调整
      model,
      messages,
      max_tokens: 2048,
      temperature: 0.2,
    }),
  });
  if (!resp.ok) throw new Error(`LLM HTTP ${resp.status}: ${await resp.text()}`);

  const json = await resp.json();
  // ⚠️ 待用户确认:响应中 assistant 文本的字段路径
  return json.choices?.[0]?.message?.content
      ?? json.reply          // 备选:有些接口用 reply
      ?? json.content        // 备选:有些接口直接返回 content
      ?? (() => { throw new Error('未识别的响应结构:' + JSON.stringify(json).slice(0, 200)); })();
}
```

**说明:** 我不掌握 MiniMax M3 API 的精确请求/响应字段,所以这里写了"猜测 + 三个常见备选 + 显式错误"的策略。用户在实施时,把 `⚠️` 标记的两处按实际文档替换即可。其他所有逻辑(think/act/observe/loop/repl)都不需要改。

---

## 6. Bash 执行

```typescript
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
const execAsync = promisify(exec);

async function execBash(cmd: string): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  try {
    const { stdout, stderr } = await execAsync(cmd, { timeout: 30_000, maxBuffer: 1024 * 1024 });
    return { stdout, stderr, exitCode: 0 };
  } catch (err: any) {
    // exec 在命令返回非 0 时会抛,但 stdout/stderr 仍可读
    return { stdout: err.stdout ?? '', stderr: err.stderr ?? String(err.message), exitCode: err.code ?? 1 };
  }
}

function formatObservation(r: { stdout: string; stderr: string; exitCode: number }): string {
  return `Observation: stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)} exitCode=${r.exitCode}`;
}
```

---

## 7. REPL 输出格式(横幅分隔版,已与用户确认)

每个 turn 一段,每个 phase 一块,长内容整体缩进在该块下,块与块之间用空行隔开。turn 数和 `msgLen` 让 loop 进度肉眼可见。

```
you> 列出当前目录所有 ts 文件

─── [TURN 1] ─────────────────────────────────
[THINK]   msgLen 2 → 3
  reply:
    Thought: 用户想知道当前目录的 .ts 文件
    Action:   bash
    Action Input: ls *.ts
  parsed: action=bash  cmd="ls *.ts"

[ACT]     running: ls *.ts

[OBSERVE] msgLen 3 → 4
  stdout: "agent-loop.ts\n"
  stderr: ""
  exit:   0

─── [TURN 2] ─────────────────────────────────
[THINK]   msgLen 4 → 5
  reply:
    Thought: 找到了 agent-loop.ts,可以回答了
    Action:   finish
    Action Input: 当前目录有 1 个 ts 文件:agent-loop.ts
  parsed: action=finish

[ACT]     finish → 返回最终答案

最终答案: 当前目录有 1 个 ts 文件:agent-loop.ts

you>
```

辅助渲染函数(用于把对象转成"banner + 缩进多行内容"的版式):

```typescript
function logBlock(phase: 'THINK' | 'OBSERVE', data: object) {
  const banner = `[${phase}]`.padEnd(10);
  const body   = JSON.stringify(data, null, 2).split('\n').join('\n  ');
  console.log(banner + body);
}
```

([ACT] 用 `console.log('[ACT]     ...')` 单行即可,因为它只有"running: cmd"或"finish → ..."两种简短情况。)

---

## 8. 错误处理(3 处)

| 失败点 | 策略 |
|--------|------|
| `callLLM` 网络/HTTP 错误 | 抛出 + 在 REPL 层 try/catch,打印错误,把错误消息作为最终答案返回 |
| `execBash` 找不到命令 / 超时 | 已被 `execAsync` 捕获成 `{stdout, stderr, exitCode}`,走 Observation 正常路径 |
| `parseReply` 模型没按格式输出 | fallback:整段 reply 当作 `finish` 答案返回,模型总能"脱身" |

外加一个**安全保险**:`MAX_TURNS` 环境变量,默认 20,超过就强制终止并返回最近一次 reply。防止模型死循环。

---

## 9. 冒烟测试(手工,不是单元测试)

在 REPL 里依次输入,验证 loop 行为:

| 输入任务 | 期望 turn 数 | 验证点 |
|----------|--------------|--------|
| `pwd` | 1 | 直接 finish,不调 bash |
| `ls -la` 然后 `总结一下` | 2 | bash 一次 + finish |
| `cat /不存在的文件` | 1+ | bash 拿到 stderr,模型决定 retry 或 finish |
| `echo 1+1 等于几?` | 1 | 纯对话,直接 finish |

---

## 10. 项目结构

```
agent-loop/
├── agent-loop.ts            # 全部代码,~150 行
├── package.json             # 只有 devDeps: typescript / tsx / @types/node
├── tsconfig.json            # strict, target ES2022, NodeNext
├── .env.example             # MINIMAX_API_KEY / MINIMAX_API_URL / MINIMAX_MODEL / MAX_TURNS
└── README.md                # 跑起来步骤 + 冒烟测试清单
```

无构建步骤:用 `tsx` 直接跑 TS,避免编译。`tsx` 作为 devDep。

`package.json` 的关键片段:

```json
{
  "name": "agent-loop-demo",
  "private": true,
  "type": "module",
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

`.env.example`:

```bash
MINIMAX_API_KEY=sk-...                 # 必填,你的 MiniMax API key
MINIMAX_API_URL=<your-endpoint-url>    # 必填,见 MiniMax M3 API 文档
MINIMAX_MODEL=MiniMax-M3
MAX_TURNS=20
```

---

## 11. Getting Started —— 安装 / 运行 / 使用

### 11.1 安装与启动

```bash
# 1. 进入目录
cd ai/agent-loop

# 2. 安装 devDeps(只有 tsx / typescript / @types/node,几十 KB)
npm install

# 3. 配置环境变量
cp .env.example .env
# 编辑 .env,填入 MINIMAX_API_KEY(其他可用默认值)

# 4. 启动 REPL
npm start      # = tsx agent-loop.ts
```

> 注:用 `npm`,不用 pnpm/yarn。`package-lock.json` 由 npm 生成,提交进 git。

### 11.2 REPL 使用

```
you> 列出当前目录所有 ts 文件

─── [TURN 1] ─────────────────────────────────
[THINK]   ...
[ACT]     running: ls *.ts
[OBSERVE] ...

─── [TURN 2] ─────────────────────────────────
[THINK]   ...
[ACT]     finish → 返回最终答案

最终答案: 当前目录有 1 个 ts 文件:agent-loop.ts

you>
```

- **输入**:直接打字,回车提交
- **退出**:`Ctrl+C`(Windows 也可用 `Ctrl+D` 触发 EOF)
- **空行**:忽略
- **多轮**:不退出可连续给任务。**每次输入是独立的 loop 调用** —— messages 数组每次新建,不同任务之间不共享上下文(学习者角度:每次都能完整看到 think→act→observe 从空 messages 开始的全过程)
- **没有内置 `/` 命令** —— 保持最简单

### 11.3 Bash 工具是怎么"注册"到 agent 的?

REACT 文本范式**没有 `tools.register()` 这样的 API**。"注册"通过 **3 处约定**完成,加新工具时也要同时改这 3 处:

| # | 位置 | 改动示例(加 `Read` 工具) |
|---|------|---------------------------|
| 1 | **System prompt**(§4.1)告诉模型有哪些 Action 可选 | `Action: <bash\|finish\|read>` |
| 2 | **`ParsedAction` 类型 + parser**(§4.2-4.3)识别新字符串 | 加 `{ kind: 'read'; payload: string }` 分支 |
| 3 | **`act()` 实现**(§6)对新 kind 做处理 | `if (action.kind === 'read') return formatRead(await readFile(action.payload));` |

**为什么这是 REACT 范式的代价**:没有框架帮你校验一致性 —— 改 prompt 但忘了改 parser,模型选 `read` 就会走到 fallback。但反过来,这种"裸露"的代价就是**学习价值**:你能直接看到"工具"这个抽象在代码里的 3 处对应物。

### 11.4 第一次跑起来的预期

如果一切配置正确,你应该看到:
- 启动时打印一行 banner(`agent-loop REPL — type a task, Ctrl+C to exit`)
- 提示符 `you> `
- 输入任务后,看到至少一轮 `[THINK] → [ACT] → [OBSERVE]` 块
- 看到 `最终答案: ...` 行

如果只看到 `you>` 后没动静:检查 `MINIMAX_API_KEY` 是否填、endpoint 是否对。

---

## 12. Open Items(实施时确认)

1. **MiniMax M3 API 精确请求/响应字段** —— 见 §5 的 `⚠️` 标记,用户按实际文档替换两处即可
2. **`MAX_TURNS` 默认值** —— 默认 20,用户可调
3. **是否要 `--task <text>` 非交互模式** —— 当前设计**不做**,坚持最简单 REPL

---

## 13. 学习产出(读这份代码后应该理解的)

1. agent 的全部状态就是 `messages: Message[]` 这个数组
2. 每次 loop 迭代 = 一次模型调用 + 一次工具执行
3. REACT-style loop 用文本解析,不用原生 function calling
4. Observation 作为 user 消息塞回,这是 vanilla REACT 的核心机制
5. 主循环的 3 个函数名(`think` / `act` / `observe`)和教科书上的三阶段一一对应

---

## 14. 已确认的关键决策(与用户对齐过)

| 维度 | 决策 |
|------|------|
| 语言 | TypeScript / Node.js |
| 模型 | 真实 MiniMax M3 API(裸 HTTP,**不**走 OpenAI 兼容层) |
| 循环范式 | REACT 文本提示(think → act → observe) |
| 入口 | REPL 交互式 |
| Bash 实现 | 原生 `child_process.exec` |
| 日志可见性 | 详细,每阶段一块(横幅分隔版) |
| 文件组织 | 单文件 `agent-loop.ts` |
