# AI思维圆桌 (Mirror Table)

> **「让思想，在分歧中变得完整」**

---

## 📌 项目简介

**AI思维圆桌 (Mirror Table)** 是一个基于大语言模型（LLM）的**多角色思维博弈系统**。旨在通过模拟不同立场、性格和思维方式的角色，围绕特定话题进行深度讨论、质疑和辩论，从而帮助用户突破思维盲区、验证想法并获得更全面的视角。

与传统的“顺从式”单点问答 AI 不同，本项目构建了一个“思维场域”，让思想在冲突与碰撞中通过自洽的逻辑闭环逐渐完善。

---

## 🎯 项目目标

- **去顺从化**：❌ 摆脱百科式、迎合式的 AI 输出；✅ 构建多视角、可冲突、可推进的思考场域。
- **内部博弈**：让 AI 通过“自我辩论”给出更完整、更客观、更具深度和可靠性的结论。
- **实战辅助**：辅助用户进行 **决策验证、逻辑论证、创意碰撞、反思训练**。

---

## 🧩 核心功能 (Features)

### 1. AI 圆桌会议
- **多角色博弈**：多个角色围绕同一话题参与讨论，具备独立人格、立场与说话风格。
- **角色分类**：
  - **现实/历史人物**：基于真实人物的思想立场、历史背景进行角色化发言。
  - **功能型虚构角色**：
    - 🎤 **主持人**：引导话题、总结阶段性结论。
    - 🕊 **和事佬**：当讨论过于对立时进行中和缓冲。
    - 🔍 **逻辑审查者**：专门指出推理漏洞与前提问题。
    - 🔥 **极端立场者**：主动制造冲突，逼出隐含假设。

### 2. 交互控制与逻辑
- **智能动态抢答**：系统基于上下文分析（如：谁被提问、谁被反驳）实时裁决下一位最适合发言的角色，而非死板轮流。
- **节拍化推进**：点击「下一位」按钮触发发言，避免信息过载，让用户有充足时间消化。
- **流式输出**：支持 SSE 流式渲染与逐字效果，增强沉浸感。
- **用户干预**：用户可随时指定某位对话者发言，或以“主持人”身份插入观点引导讨论。

### 3. 沉浸式体验
- **情绪映射**：输出当前发言的情绪表情（轻松、不屑、愤怒、平静、认同等）。
- **语音合成**：集成 Web Speech API，根据角色性别/性格映射不同的语音参数实现朗读。
- **可视化对话记录**：底部按时间倒序排列（最新在上），清晰呈现观点演化过程。

### 4. 数据管理
- **持续对话**：支持在已有上下文基础上追问或更换问题。
- **导出保存**：一键导出完整会议记录为 **JSON / Markdown** 格式。
- **本地存储**：会话数据存于 LocalStorage，保护隐私。

---

## 🏗 技术架构 (Technical Architecture)

### 1. 开发栈
- **Frontend**: Next.js (App Router), React, Tailwind CSS, Framer Motion (动画)
- **Backend API**: Next.js API Routes (Serverless Functions)
- **Core AI**: DeepSeek-V3 / DeepSeek-Reasoner (支持思维链长推理)
- **Utilities**: Web Speech API, LocalStorage

### 2. 系统拓扑图
```mermaid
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
        NextAPI["/api/meeting/next"]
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
```

### 3. 核心机制详解
- **上下文构建**：将会议背景、角色设定（System Prompt）及历史对话组装成 CoT (Chain of Thought) 引导 Prompt。
- **输出稳定性**：后端强制 JSON Mode 输出并增加解析容错，确保 `{ speaker_id, content, mood }` 结构的稳定性。
- **冲突等级设定**：在 Prompt 中动态设定冲突颗粒度，激化观点碰撞。

---

## 🚀 快速启动

### 1. 安装依赖
```bash
npm install
```

### 2. 配置环境变量
在目录根创建 `.env.local`：
```bash
DEEPSEEK_API_KEY=你的KEY
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-reasoner
DEEPSEEK_SUMMARY_MODEL=deepseek-chat
```

### 3. 运行开发服务
```bash
npm run dev
```
访问：`http://localhost:3000`

---

## �️ 交互演练 (Manual Verification)

1. **观察自动路由**：点击「下一位」时，顶部会显示“正在分析局势...”，随后弹出“局势分析”提示条（如：反驳上一位观点）。
2. **测试手动干预**：在下拉框强制选定角色，系统将跳过路由直接生成。
3. **测试追问技巧**：输入 `@角色名 你怎么看？`，系统应能精准识别并触发对应角色反馈。

---

## ⚠️ 注意事项与规划

### 当前状态
- **延迟说明**：由于智能路由增加了一次模型逻辑判断，点击后会有 1-2 秒的路由延迟。
- **模型要求**：建议使用具备推理能力的模型以保证逻辑深度。

### 未来演进
- [ ] **知识库增强**：支持 RAG (PDF/TXT 上传)，让辩论基于特定业务资料。
- [ ] **多模态增强**：根据角色情绪动态生成实时头像或表情反馈。
- [ ] **后端持久化**：引入 Supabase 实现全平台同步与分享。

---

## 📄 LICENSE
MIT
