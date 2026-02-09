import { NextResponse } from 'next/server';
import type { MeetingData, Participant, DialogueItem, SpeakerRoutingResponse } from '../../../types/meeting';

type RouterRequestBody = Pick<MeetingData, 'meeting_title' | 'participants' | 'dialogue' | 'meeting_background'>;

type DeepSeekChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

const MAX_DIALOGUE_ITEMS = 20; // 路由不需要太长的历史，最近20条足够分析局势

function systemPrompt(participantCount: number): string {
  return [
    'You are the "Director" of a fierce round-table debate.',
    `There are ${participantCount} participants. Your job is to decide WHO should speak next based on the conversation flow.`,
    '',
    'Rules for decision:',
    '1. Priority: If someone was directly asked a question or aggressively challenged, they MUST speak next.',
    '2. Balance: If someone hasn\'t spoken for a while but has a relevant conflicting viewpoint, let them speak.',
    '3. Conflict: Choose the person who is most likely to disagree or attack the previous speaker\'s point.',
    '4. User Interaction: If the user (speaker_id="user") just spoke, analyze their intent. Who are they asking? If general, who is best suited to answer?',
    '',
    'Output JSON ONLY: { "next_speaker_id": "...", "reason": "..." }',
    '- next_speaker_id: Must be one of the participant IDs provided.',
    '- reason: A short explanation (in Chinese) of why this person was chosen (e.g., "被用户直接提问", "反驳上一位观点", "补充关键信息").'
  ].join('\n');
}

function buildUserPrompt(input: RouterRequestBody): string {
  const safeParticipants = input.participants.map((p: Participant) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    role: p.id === 'user' ? 'User/Moderator' : 'Participant'
  }));

  const dialogue = input.dialogue.length > MAX_DIALOGUE_ITEMS
    ? input.dialogue.slice(-MAX_DIALOGUE_ITEMS)
    : input.dialogue;
    
  const safeDialogue = dialogue.map((d: DialogueItem) => ({
    speaker: d.speaker_id,
    content: d.content.substring(0, 100) + (d.content.length > 100 ? '...' : ''), // 截断内容节省token
    target: d.target_speaker_id
  }));

  return JSON.stringify(
    {
      context: {
        title: input.meeting_title,
        background: input.meeting_background
      },
      participants: safeParticipants,
      recent_history: safeDialogue
    },
    null,
    2
  );
}

function extractJsonObject(text: string): unknown {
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

export async function POST(req: Request) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: '缺少 DEEPSEEK_API_KEY' }, { status: 500 });
  }

  let body: RouterRequestBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '无效的 JSON' }, { status: 400 });
  }

  if (!body.participants || body.participants.length < 2) {
    return NextResponse.json({ error: '参与者不足' }, { status: 400 });
  }

  const baseUrl = process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com';
  const url = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;
  
  // 使用较快的模型进行路由
  const model = process.env.DEEPSEEK_SUMMARY_MODEL || 'deepseek-chat';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000); // 10秒超时，路由必须快

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.5, // 较低温度以获得稳定结果
        messages: [
          { role: 'system', content: systemPrompt(body.participants.length) },
          { role: 'user', content: buildUserPrompt(body) },
        ],
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });
    
    clearTimeout(timeoutId);

    if (!resp.ok) {
        // Fallback: 如果路由失败，返回随机或顺序
        // 这里简单抛错，由前端处理 Fallback
        throw new Error(`Router API Error: ${resp.status}`);
    }

    const json = (await resp.json()) as DeepSeekChatCompletionResponse;
    const content = json.choices?.[0]?.message?.content;
    
    if (!content) throw new Error('Empty response');

    const parsed = extractJsonObject(content) as any;
    
    // 验证返回的 speaker_id 是否有效
    const isValidSpeaker = body.participants.some(p => p.id === parsed.next_speaker_id);
    if (!isValidSpeaker) {
        // Fallback to sequential if invalid
         const lastSpeakerId = body.dialogue[body.dialogue.length - 1]?.speaker_id;
         const lastIndex = body.participants.findIndex(p => p.id === lastSpeakerId);
         const nextIndex = (lastIndex + 1) % body.participants.length;
         parsed.next_speaker_id = body.participants[nextIndex].id;
         parsed.reason = 'ID无效，回退为轮询';
    }

    return NextResponse.json(parsed as SpeakerRoutingResponse);

  } catch (e) {
    clearTimeout(timeoutId);
    console.error('Router Error:', e);
    // 发生错误时，返回 500，前端应捕获并回退到手动/轮训模式
    return NextResponse.json({ error: 'Router failed', details: String(e) }, { status: 500 });
  }
}
