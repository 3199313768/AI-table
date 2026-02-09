import { NextResponse } from 'next/server';

type DeepSeekChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

function systemPrompt(): string {
  return [
    '你是一个专业的角色特征描述生成器，用于"AI思维圆桌"应用。',
    '你的任务是根据角色名称，生成详细、准确的角色特征描述。',
    '',
    '输出格式要求：',
    '- 使用纯文本格式，不要使用JSON或Markdown',
    '- 描述应包含以下部分：',
    '  1. 关注点：角色的核心关注领域和思考角度',
    '  2. 判断标准：角色做判断时的主要依据和原则',
    '  3. 典型提问：角色在讨论中可能提出的典型问题（2-3个）',
    '  4. 盲区：角色可能忽视或过度强调的方面',
    '',
    '- 每个部分用换行分隔，格式如下：',
    '关注点: [描述内容]',
    '判断标准: [描述内容]',
    '典型提问: [问题1] 或 [问题2]',
    '盲区: [描述内容]',
    '',
    '- 描述要具体、有深度，体现角色的独特性和思维特点',
    '- 如果是知名人物，要基于其真实的历史背景、言论和思想',
    '- 如果是虚构角色，要创造性地设计其思维特征',
  ].join('\n');
}

function buildUserPrompt(roleName: string): string {
  return `请为角色"${roleName}"生成详细的角色特征描述。\n\n要求：\n1. 如果这是一个真实的历史人物或公众人物，请基于其真实的背景、言论和思想特征来生成描述\n2. 如果这是一个虚构角色，请创造性地设计其思维特征\n3. 描述要具体、有深度，能够帮助AI在圆桌讨论中准确模拟该角色的思维方式和发言风格`;
}

export async function POST(req: Request) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: '缺少环境变量 DEEPSEEK_API_KEY' },
      { status: 500 }
    );
  }

  let body: { roleName: string };
  try {
    body = (await req.json()) as { roleName: string };
  } catch {
    return NextResponse.json({ error: '请求体不是有效 JSON' }, { status: 400 });
  }

  if (!body.roleName || typeof body.roleName !== 'string' || body.roleName.trim().length === 0) {
    return NextResponse.json({ error: 'roleName 必填且不能为空' }, { status: 400 });
  }

  const baseUrl = process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com';
  const url = baseUrl.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL ?? 'deepseek-reasoner',
      temperature: 0.8,
      messages: [
        { role: 'system', content: systemPrompt() },
        { role: 'user', content: buildUserPrompt(body.roleName.trim()) },
      ],
    }),
  });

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

  return NextResponse.json({
    description: content.trim(),
  });
}
