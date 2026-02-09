import { NextResponse } from 'next/server';
import type { MeetingData, Participant, DialogueItem } from '../../../types/meeting';

type NextRequestBody = Pick<MeetingData, 'meeting_title' | 'participants' | 'dialogue' | 'meeting_background'> & {
  next_speaker_id: string;
};

type DeepSeekChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

const MAX_DIALOGUE_ITEMS = 40;

function systemPrompt(participantCount: number): string {
  return [
    'You are the backend engine for "MirrorTable" (镜面圆桌).',
    `Your goal is to simulate a fierce, conflict-heavy round-table debate among ${participantCount} distinct personas regarding a user's decision. Each persona has its own stance and style as described.`,
    '',
    'Rules:',
    '- Conflict Level: 9/10. No politeness. Attack the previous speaker’s flaws.',
    '- Output JSON ONLY. No markdown. No code block.',
    '- For each participant, emotionIntensity is 1-5. Higher means more emotional and confrontational.',
    '- Respect maxResponseLength when provided (maximum character count for content).',
    '- Use knowledgeBase to ground arguments with concrete facts when available.',
    '- Use memory to keep the persona consistent with their last stance and tone.',
    '- If the latest user message includes target_speaker_id, respond as that target and directly address the user request.',
    '',
    'Task:',
    '- You will be given the meeting title, participants (with description), and dialogue so far.',
    '- Generate ONLY the NEXT utterance as a single JSON object with keys: speaker_id, content, mood.',
    '- speaker_id MUST equal the provided next_speaker_id.',
    '- content should be 1-4 sentences, aggressive and specific, and MUST reference at least one prior point when dialogue exists. When dialogue includes a user question (speaker_id "user"), address it.',
    '- **IMPORTANT: content MUST be in Chinese (Simplified Chinese). Do not use English or other languages.**',
    '- mood should be a short Chinese word like: 愤怒、兴奋、分析、共情、沮丧、平静、不屑.',
  ].join('\n');
}

function buildUserPrompt(input: NextRequestBody): string {
  const safeParticipants = input.participants.map((p: Participant) => ({
    id: p.id,
    name: p.name,
    description: p.description ?? p.id,
    emotionIntensity: p.emotionIntensity,
    maxResponseLength: p.maxResponseLength,
    knowledgeBase: p.knowledgeBase,
    memory: p.memory,
    model: p.model,
  }));

  const dialogue = input.dialogue.length > MAX_DIALOGUE_ITEMS
    ? input.dialogue.slice(-MAX_DIALOGUE_ITEMS)
    : input.dialogue;
  const safeDialogue = dialogue.map((d: DialogueItem) => ({
    speaker_id: d.speaker_id,
    content: d.content,
    mood: d.mood,
    target_speaker_id: d.target_speaker_id,
  }));

  return JSON.stringify(
    {
      meeting_title: input.meeting_title,
      meeting_background: input.meeting_background ?? '',
      participants: safeParticipants,
      dialogue_so_far: safeDialogue,
      next_speaker_id: input.next_speaker_id,
    },
    null,
    2
  );
}

function extractJsonObject(text: string): unknown {
  // DeepSeek / OpenAI 兼容接口一般会返回纯 JSON，但为了稳健：尝试截取第一个 {...} 片段
  const trimmed = text.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) return JSON.parse(trimmed);

  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    const slice = trimmed.slice(start, end + 1);
    return JSON.parse(slice);
  }
  throw new Error('模型输出不是 JSON 对象');
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function applyMaxLength(content: string, maxLength?: number): string {
  if (!maxLength || maxLength <= 0) return content;
  if (content.length <= maxLength) return content;
  return content.slice(0, maxLength).trim();
}

export async function POST(req: Request) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: '缺少环境变量 DEEPSEEK_API_KEY' },
      { status: 500 }
    );
  }

  let body: NextRequestBody;
  try {
    body = (await req.json()) as NextRequestBody;
  } catch {
    return NextResponse.json({ error: '请求体不是有效 JSON' }, { status: 400 });
  }

  if (!body.meeting_title || typeof body.meeting_title !== 'string') {
    return NextResponse.json({ error: 'meeting_title 必填' }, { status: 400 });
  }
  if (!Array.isArray(body.participants) || body.participants.length === 0) {
    return NextResponse.json({ error: 'participants 必填' }, { status: 400 });
  }
  for (const participant of body.participants) {
    if (!participant || typeof participant.id !== 'string' || typeof participant.name !== 'string') {
      return NextResponse.json({ error: 'participants 格式不正确' }, { status: 400 });
    }
  }
  if (!Array.isArray(body.dialogue)) {
    return NextResponse.json({ error: 'dialogue 必须为数组' }, { status: 400 });
  }
  if (!body.next_speaker_id || typeof body.next_speaker_id !== 'string') {
    return NextResponse.json({ error: 'next_speaker_id 必填' }, { status: 400 });
  }

  const baseUrl = process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com';
  const url = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;

  const speakerConfig = body.participants.find((p) => p.id === body.next_speaker_id);
  const model = speakerConfig?.model?.trim() || process.env.DEEPSEEK_MODEL || 'deepseek-reasoner';

  let resp: Response;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 300000);
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.9,
        messages: [
          { role: 'system', content: systemPrompt(body.participants.length) },
          { role: 'user', content: buildUserPrompt(body) },
        ],
        // 确保输出中文
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });
  } catch (e) {
    clearTimeout(timeoutId);
    const message = e instanceof Error ? e.message : '请求失败';
    return NextResponse.json(
      { error: 'DeepSeek 请求异常', detail: message },
      { status: 504 }
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    let detail: unknown = text;
    try {
      detail = JSON.parse(text);
    } catch {
      // keep text
    }
    const status = resp.status;
    let errorMsg = `DeepSeek 请求失败: ${status}`;
    if (status === 401 || status === 403) {
      const msg = typeof detail === 'object' && detail !== null && 'error' in detail
        ? (detail as { error?: { message?: string } }).error?.message
        : null;
      errorMsg = `API 密钥认证失败 (${status})。请确认：1) 在 platform.deepseek.com 检查密钥是否有效、未过期、有余额；2) .env.local 中 DEEPSEEK_API_KEY 无空格/换行；3) 修改 .env.local 后已重启 Next.js 开发服务器。${msg ? ` 服务端返回: ${msg}` : ''}`;
    }
    return NextResponse.json(
      { error: errorMsg, detail },
      { status: status === 429 ? 429 : 502 }
    );
  }

  const json = (await resp.json()) as DeepSeekChatCompletionResponse;
  const content = json.choices?.[0]?.message?.content;
  if (!content) {
    return NextResponse.json(
      { error: 'DeepSeek 返回内容为空', raw: json },
      { status: 502 }
    );
  }

  let parsed: unknown;
  try {
    parsed = extractJsonObject(content);
  } catch (e) {
    return NextResponse.json(
      { error: '解析模型输出失败', detail: e instanceof Error ? e.message : String(e), raw: content },
      { status: 502 }
    );
  }

  if (!isRecord(parsed)) {
    return NextResponse.json(
      { error: '模型输出不是 JSON 对象', raw: parsed },
      { status: 502 }
    );
  }

  const speaker_id = parsed.speaker_id;
  const outContent = parsed.content;
  const mood = parsed.mood;

  if (speaker_id !== body.next_speaker_id) {
    return NextResponse.json(
      { error: '模型 speaker_id 不匹配', expected: body.next_speaker_id, got: speaker_id, raw: parsed },
      { status: 502 }
    );
  }
  if (typeof outContent !== 'string' || outContent.trim().length === 0) {
    return NextResponse.json(
      { error: '模型 content 为空或非法', raw: parsed },
      { status: 502 }
    );
  }

  const trimmedContent = applyMaxLength(outContent, speakerConfig?.maxResponseLength);

  return NextResponse.json({
    speaker_id,
    content: trimmedContent,
    mood: typeof mood === 'string' ? mood : undefined,
  });
}

