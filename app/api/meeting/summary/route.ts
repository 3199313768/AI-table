import { NextResponse } from 'next/server';
import type { MeetingData } from '../../../types/meeting';

type DeepSeekChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

function systemPrompt(): string {
  return [
    '你是一个专业的会议总结生成器，用于"AI思维圆桌"应用。',
    '你的任务是根据圆桌讨论的对话记录，生成一份结构化的会议总结。',
    '',
    '输出格式要求：',
    '- 使用JSON格式，包含以下字段：',
    '  - key_points: 关键分歧点（数组，每个元素是一个分歧点描述）',
    '  - consensus: 共识点（数组，每个元素是一个共识描述）',
    '  - suggestions: 建议（数组，每个元素是一个建议描述）',
    '  - summary: 总体总结（字符串，200-300字）',
    '',
    '- 总结要客观、准确，基于对话内容',
    '- 关键分歧点要突出不同角色的观点差异',
    '- 共识点要总结各方都认同的内容',
    '- 建议要实用、可操作',
  ].join('\n');
}

function buildUserPrompt(data: MeetingData): string {
  const participantNames = data.participants.map((p) => p.name).join('、');
  const dialogueText = data.dialogue
    .map((d, idx) => {
      const speakerName = d.speaker_id === 'user' ? '用户' : (data.participants.find((p) => p.id === d.speaker_id)?.name ?? d.speaker_id);
      return `[${idx + 1}] ${speakerName}: ${d.content}`;
    })
    .join('\n');

  return `请为以下圆桌讨论生成总结：

会议主题：${data.meeting_title}

会议背景：${data.meeting_background ?? '无'}

参与者：${participantNames}

对话记录（“用户”为提问者追问）：
${dialogueText}

请生成结构化的会议总结。`;
}

export async function POST(req: Request) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: '缺少环境变量 DEEPSEEK_API_KEY' },
      { status: 500 }
    );
  }

  let body: MeetingData;
  try {
    body = (await req.json()) as MeetingData;
  } catch {
    return NextResponse.json({ error: '请求体不是有效 JSON' }, { status: 400 });
  }

  if (!body.meeting_title || typeof body.meeting_title !== 'string') {
    return NextResponse.json({ error: 'meeting_title 必填' }, { status: 400 });
  }
  if (!Array.isArray(body.participants) || body.participants.length === 0) {
    return NextResponse.json({ error: 'participants 必填' }, { status: 400 });
  }
  if (!Array.isArray(body.dialogue) || body.dialogue.length === 0) {
    return NextResponse.json({ error: 'dialogue 必填且不能为空' }, { status: 400 });
  }

  const baseUrl = process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com';
  const url = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;

  const summaryModel = body.summary_model || process.env.DEEPSEEK_SUMMARY_MODEL || 'deepseek-chat';
  
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 300000); // 300s timeout

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: summaryModel,
      temperature: 0.7,
      messages: [
        { role: 'system', content: systemPrompt() },
        { role: 'user', content: buildUserPrompt(body) },
      ],
      response_format: { type: 'json_object' },
    }),
    signal: controller.signal,
  });
  
  clearTimeout(timeoutId);

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    return NextResponse.json(
      { error: `DeepSeek 请求失败: ${resp.status}`, detail: text },
      { status: 502 }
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
    parsed = JSON.parse(content);
  } catch (e) {
    return NextResponse.json(
      { error: '解析模型输出失败', detail: e instanceof Error ? e.message : String(e), raw: content },
      { status: 502 }
    );
  }

  return NextResponse.json(parsed);
}
