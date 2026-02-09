# AI思维圆桌（Ai Mind Roundtable）

> **「让思想，在分歧中变得完整」**

------

## 📌 项目简介

**思维圆桌（Mind Roundtable）** 是一个以「**多角色思维博弈**」为核心的 AI 圆桌会议系统。

与传统“顺从式问答 AI”不同，本项目通过**引入多个具有不同立场、性格与思维方式的角色**，围绕同一问题展开轮流讨论、相互质疑与观点碰撞，从而帮助用户：

- 扩展思维边界
- 验证想法可行性
- 发现隐藏前提与逻辑漏洞
- 获得更接近真实世界复杂性的答案

这里不是一个 AI 在“回答你”， 而是一张圆桌，在**为你的问题进行一场思想博弈**。

------

## 🎯 项目目标

- ❌ 摆脱“百科式、迎合式”的 AI 输出
- ✅ 构建一个 **多视角、可冲突、可推进的思考场域**
- ✅ 让 AI 通过“内部博弈”给出更完整、更可靠的结论
- ✅ 辅助用户进行 **决策、论证、创意、反思与思维训练**

------

## 🧩 核心功能

### 1️⃣ AI 圆桌会议（核心）

- 多个角色围绕**同一话题**参与讨论
- 每个角色具备**独立人格、立场与说话风格**
- 采用**轮转发言机制**，避免信息噪音与同时输出混乱

------

### 2️⃣ 角色轮流发言（可控节奏）

- 每次仅由**一位角色发言**
- 发言采用**流式输出**（逐字显示），增强沉浸感
- 输出当前发言的情绪（emotion）表情（轻松，不屑，愤怒，平静，认同...）。
- 用户点击「**下一位**」按钮，控制对话推进节奏
- 避免“AI 一次性倒垃圾式输出”

------

### 3️⃣ 对话顺序记录

- 底部展示完整对话记录
- 按 **时间倒序排列**（最新发言在最上方）
- 清晰呈现观点演化过程

------

### 4️⃣ 持续对话 / 多轮讨论

- 一轮讨论结束后，用户可：
  - ✅ 结束会议并保存完整记录
  - 🔁 继续追问同一话题
  - 🔄 更换问题，让角色在已有上下文基础上继续讨论

------

## 🎭 角色系统设计

### 🧑‍💼 现实 / 历史人物角色

- 用户可指定真实人物或历史人物参与讨论
- 用户可自定义创建角色
- AI 将基于其：
  - 性格特征
  - 思想立场
  - 历史背景
  - 语言风格 进行角色化发言

------

### 🧙‍♂️ 虚构角色（功能型）

系统内置 / 用户自定义虚构角色，用于结构控制与情绪调节，例如：

- 🎤 **主持人**：引导话题、总结阶段性结论
- 🕊 **和事佬**：当讨论过于对立时进行缓冲
- 🔍 **逻辑审查者**：专门指出推理漏洞与前提问题
- 🔥 **极端立场者**：主动制造冲突，逼出隐含假设

### 🤖AI模块

- 这一版**使用单个大模型模拟**多个角色对话输出

#### 使用模型

**模型**：deepseek-reasoner
**base_url**：`https://api.deepseek.com`（出于与 OpenAI 兼容考虑，您也可以将 `base_url` 设置为 `https://api.deepseek.com/v1` 来使用，但注意，此处 `v1` 与模型版本无关。）
**api-key**：取本地环境变量中的"DEEPSEEK_API_KEY"

#### 调用说明

- DeepSeek API 使用与 OpenAI 兼容的 API 格式，通过修改配置，您可以使用 OpenAI SDK 来访问 DeepSeek API，或使用与 OpenAI API 兼容的软件。
- **`deepseek-chat` 和 `deepseek-reasoner` 都已经升级为 DeepSeek-V3.2。**`deepseek-chat` 对应 DeepSeek-V3.2 的**非思考模式**，`deepseek-reasoner` 对应 DeepSeek-V3.2 的**思考模式**。

------

## 🚀 本地启动（Next.js）

### 1) 安装依赖

```bash
cd mirror-table
npm install
```

### 2) 配置环境变量

在 `mirror-table` 目录下创建 `.env.local`：

```bash
DEEPSEEK_API_KEY=你的key
# 可选：默认 https://api.deepseek.com
DEEPSEEK_BASE_URL=https://api.deepseek.com
# 可选：默认 deepseek-reasoner
DEEPSEEK_MODEL=deepseek-reasoner
# 可选：会议总结使用的模型，默认 deepseek-chat（总结无需思考链，更快更省）
DEEPSEEK_SUMMARY_MODEL=deepseek-chat
```

### 3) 启动开发服务

```bash
npm run dev
```

打开浏览器访问 `http://localhost:3000`。

------

## 🕹️ 交互说明（当前实现）

- **逐步生成**：每次点击「下一条」，前端会调用后端接口 `/api/meeting/next`，让模型生成“下一位角色”的一句发言（JSON），前端再用逐字效果渲染。
- **轮转顺序**：默认顺序为 `momo → oldk → neo → lin` 循环。
- **对话记录**：底部展示对话记录，按时间倒序（最新在上）。
- **保存记录**：支持下载完整会议为 **JSON / Markdown**。

AI思维圆桌 (Mirror Table) - 项目深度分析文档
1. 项目概述
AI思维圆桌 (Mirror Table) 是一个基于大语言模型（LLM）的多角色思维博弈系统。旨在通过模拟不同立场、性格和思维方式的角色，围绕特定话题进行深度讨论、质疑和辩论，从而帮助用户突破思维盲区、验证想法并获得更全面的视角。与传统的单点问答式 AI 不同，该项目构建了一个“思维场域”，让思想在冲突与碰撞中通过自洽的逻辑闭环逐渐完善。

2. 需求分析 (Requirements Analysis)
2.1 核心痛点
信息茧房与单一视角：传统 AI 助手通常顺从用户意图，难以提供批判性视角或通过多角度审视问题。
缺乏深度思考过程：用户往往直接获得结论，而忽略了结论产生的辩证过程，缺失了思维训练的机会。
决策验证困难：个人决策往往受限于个人认知局限，难以在执行前进行全面的沙盘推演。
2.2 用户目标
扩展认知边界：看到未曾设想的观点和漏洞。
模拟真实博弈：在低成本环境下模拟真实世界的复杂会议或谈判。
辅助决策制定：通过激烈的观点碰撞，筛选出经得起推敲的一致性结论。
2.3 功能性需求
多角色模拟：系统需支持创建和管理多个具有独立人格、立场和知识库的 AI 角色。
自动化圆桌讨论：角色间需能自动轮流发言，并根据上下文进行反驳、支持或补充。
沉浸式体验：提供流式文字输出、情感化表达（表情/语气）以及语音朗读功能。
讨论控制：用户可干预讨论进程（暂停、继续、指定下一位发言者、追问）。
会话记录与回溯：完整保存会议记录，支持导出和从历史记录继续讨论。
2.4 非功能性需求
响应速度：流式输出需保证首字延迟在可接受范围内。
模型兼容性：核心逻辑需适配具备推理能力的模型（如 DeepSeek-Reasoner）以保证逻辑深度。
数据隐私：会话数据在本地存储（LocalStorage/SessionStorage），保护用户隐私。
3. 功能定义 (Functional Definition)
3.1 角色系统 (Role System)
预置角色：系统内置经典角色模板（如：激进派、保守派、逻辑分析师、和事佬等）。
自定义角色：支持用户配置角色名称、头像、性格描述、情绪强度、初始立场及知识库。
角色记忆：角色需具备短期记忆，能记住自己及他人的历史发言，保持立场的一致性。
3.2 会议室 (Meeting Room)
议题设置：支持用户输入会议主题及背景信息。
角色选择：从角色池中选择参与本场会议的角色（建议 2-5 人）。
自动轮转机制：
默认按预定顺序发言。
支持基于对话逻辑的动态抢答（未来规划）。
实时反馈：
文字流：逐字显示发言内容。
情绪标签：显示当前发言者的情绪状态（如：愤怒、冷静、犹豫）。
语音合成：TTS 朗读发言内容。
3.3 交互与控制 (Interaction & Control)
下一位 (Next Turn)：用户点击触发下一位角色发言，给予用户阅读思考的时间。
指定发言：用户可强制指定某位角色立即发言。
用户介入：用户可随时以“主持人”或“参与者”身份插入发言，引导或打断讨论。
会议总结：一键生成当前讨论的摘要、共识点及分歧点。
3.4 数据管理
历史记录：自动保存会议记录到本地。
导出功能：支持导出为 JSON 或 Markdown 格式。
4. 技术架构 (Technical Architecture)
4.1 总体架构图 (Conceptual Architecture)
⚠️ Failed to render Mermaid diagram: Parse error on line 7
graph TD
    User[用户] --> Frontend[Next.js 前端应用]
    
    subgraph "前端层 (Client)"
        RoleMgr[角色管理模块]
        SessionMgr[会话管理模块]
        TTS[语音合成模块 (Web Speech API)]
        LocalStore[本地存储 (LocalStorage)]
    end
    
    Frontend --> RoleMgr
    Frontend --> SessionMgr
    Frontend --> TTS
    SessionMgr <--> LocalStore
    
    subgraph "后端服务层 (Next.js API Routes)"
        NextAPI[/api/meeting/next]
        PromptEng[提示词工程模块]
    end
    
    Frontend -- HTTP POST --> NextAPI
    NextAPI --> PromptEng
    
    subgraph "模型层 (LLM Provider)"
        DS[DeepSeek API]
    end
    
    PromptEng -- JSON Req --> DS
    DS -- JSON Res --> PromptEng
    PromptEng --> NextAPI
4.2 核心模块详解
A. 前端交互层 (Next.js + React)
技术栈：Next.js (App Router), React, Tailwind CSS, Framer Motion (动画).
核心组件：

RoundtableDiscussion.tsx
: 会议主控台，负责状态流转、API 调用调度及渲染。

RoleSelection.tsx
: 会议前的配置页面。

SpeechBubble.tsx
: 气泡组件，展示对话内容及情绪。
状态管理：主要依赖 React Context 和 Local Hooks。
B. 后端逻辑层 (Serverless Functions)
路由：/api/meeting/next
职责：
上下文构建：将会议背景、角色设定（System Prompt）及历史对话（Dialogue History）组装成 LLM 可理解的 Prompt。
Prompt Engineering：
采用 CoT (Chain of Thought) 引导模型进行深层逻辑推演。
强制 JSON 格式输出，确保结构化数据（发言者ID、内容、情绪）的稳定性。
设定 冲突等级 (Conflict Level)，激化观点碰撞。
模型调用：通过标准 HTTP 接口调用 DeepSeek 服务。
4.3 数据流 (Data Flow)
初始化：用户设定议题 -> 前端组装初始 

Participant
 列表。
轮次执行：
前端发送 Current Dialogue + Next Speaker ID 到后端。
后端构建 Prompt，请求 LLM 生成 Next Utterance。
LLM 返回 JSON { speaker_id, content, mood }。
后端转发至前端。
渲染与存储：
前端更新 UI，流式展示文字。
调用 Web Speech API 播放语音。
更新 LocalStorage 中的会议记录。
5. 关键技术难点与解决方案
难点	解决方案
角色一致性	在 System Prompt 中通过 Description 和 

Memory
 字段持续强化角色人设，并在每次请求中携带最近 N 条对话历史。
逻辑深度与幻觉	选用推理能力强的模型（deepseek-reasoner）；通过 Prompt 强调“引用事实”、“指出逻辑漏洞”。
输出格式稳定性	强制 JSON Mode 输出；后端增加 JSON 解析容错与重试机制。
语音自然度	优先调用浏览器中质量较高的中文语音包；根据角色性别/性格映射不同的语音参数（音调、语速）。
6. 未来演进规划
动态抢答机制：不再固定轮转，而是由 LLM 判断谁最应该发言（意图识别）。
知识库增强：支持上传文档（PDF/TXT），让角色基于特定资料进行辩论（RAG）。
多模态交互：生成角色动态头像或表情包，增强视觉冲击力。
云端同步：引入数据库（PostgreSQL/Supabase），支持多设备同步及社区分享。


动态抢答机制 (Dynamic Turn-taking) - 功能演练
我们已经成功实现了“动态抢答机制”，现在的圆桌会议将不再是死板的轮流发言，而是由 AI 导演根据话题局势实时裁决下一位发言者。

✨ 新增功能
1. 智能话语权路由 (Smart Routing)
机制：每次点击“下一位”时，系统会先调用 /api/meeting/router。
逻辑：基于上下文分析谁被提问、谁被反驳或谁最应该补充。
UI 反馈：
加载时显示“正在分析局势...”。
成功路由后，顶部会弹出“局势分析”提示条，说明选择该角色的原因（例如：“被用户直接提问”、“反驳上一位观点”）。
2. 手动干预优化
强制指定：你可以通过下拉菜单手动选择下一位发言者。此时系统跳过智能路由，直接执行你的指令（无分析延迟）。
用户追问：在追问框旁可以选择“指定回答角色”。
🧪 如何验证 (Manual Verification)
由于自动测试被取消，请按以下步骤进行体验：

启动会议：npm run dev 并在浏览器打开 http://localhost:3000。
观察自动路由：
进入会议室，点击【下一位】。
观察是否有蓝色“正在分析局势...”的状态条。
观察是否弹出“局势分析：xxx”的提示。
确认下一位发言者是否符合逻辑（而非单纯的 1->2->3->4）。
测试手动指定：
在“指定下一位发言”下拉框选择特定角色。
点击【下一位】。
确认系统是否立即生成该角色的发言（无“分析局势”过程）。
测试追问：
输入一个针对性问题（如“@乔布斯 你怎么看？”）。
系统应能智能识别并让乔布斯发言（或者你可以手动指定）。
⚠️ 注意事项
延迟：智能路由增加了一次模型调用，点击后可能会多等待 1-2 秒。
费用：每次路由消耗少量 Token (使用 deepseek-chat 模型)。

Comment
