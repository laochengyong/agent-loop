# agent-loop-demo

极简的 REACT agent 循环(Think → Act → Observe),只配一个 Bash 工具,用于学习 agent 循环的内部工作原理。

## 环境要求

- Node.js >= 20(为了使用内置的 `fetch` 和 `node:readline`)
- 一个 MiniMax M3 的 API key 和 endpoint

## 安装与运行

```bash
npm install
cp .env.example .env
# 编辑 .env:填入 MINIMAX_API_KEY 和 MINIMAX_API_URL
npm start
```

> 注意:`agent-loop.ts` 在第 6 行执行 `import 'dotenv/config'`,目的是把 `.env` 加载到 `process.env`。不像 Next.js / Vite, **`tsx` 不会自动加载 `.env`** —— 如果没有这一行,即便你填了 `.env` 也会报 `missing env var` 错误。

你会看到:

```
agent-loop REPL — 输入任务,Ctrl+C 退出
you>
```

输入任务,按回车。循环每轮会打印一个横幅,显示 Think → Act → Observe 三个阶段,然后给出最终答案。按 Ctrl+C 退出。

## 它做什么(三阶段)

| 阶段     | 函数        | 发生的事情                                                                   |
|----------|-------------|------------------------------------------------------------------------------|
| THINK    | `think()`   | 调用 MiniMax M3,传入当前消息列表,解析回复中的动作。                          |
| ACT      | `act()`     | 执行 Bash(或在 `finish` 时返回最终答案)。                                    |
| OBSERVE  | `observe()` | 把 Bash 的执行结果以 user 角色的身份推回消息列表。                            |

循环在 `agentLoop(task)` 中运行。REPL(`runRepl`)只负责读取输入、调用 `agentLoop`、打印返回值。

## 手动冒烟测试

在 REPL 中,尝试下面这些输入并核对预期的 `[TURN N]` 块数量:

| 输入任务                              | 预期轮数 | 原因                                          |
|---------------------------------------|---------:|-----------------------------------------------|
| `echo 1+1 等于几?`                    |        1 | 纯问答 —— 模型直接 finish,不调用 bash。      |
| `pwd`                                 |        1 | 同上 —— 这里 `pwd` 走对话式回答。             |
| `ls -la` 然后 `总结一下`(两轮)       |        2 | 第一轮 bash,第二轮 finish。                   |
| `cat /不存在的文件`                    |       1+ | Bash 返回 stderr;模型会重试或 finish。        |

## 单文件架构

`agent-loop.ts`(约 200 行)按 banner 分块组织:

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

自顶向下阅读。最底下的 driver(`runRepl`)就是 `npm start` 的入口 —— 它刻意写得薄:只调用 `agentLoop(task)` 然后打印结果。

## 设计文档

参见 [`docs/superpowers/specs/2026-06-18-agent-loop-demo-design.md`](./docs/superpowers/specs/2026-06-18-agent-loop-demo-design.md)。