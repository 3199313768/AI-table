export type ParticipantPosition = 'top-left' | 'bottom-left' | 'top-right' | 'bottom-right';

export interface Participant {
  id: string;
  name: string;
  emoji: string;
  color: string;
  position: ParticipantPosition;
  /** 角色立场/风格描述，用于生成发言 */
  description?: string;
  /** 情绪强度 1-5 */
  emotionIntensity?: number;
  /** 单次发言最大字符数 */
  maxResponseLength?: number;
  /** 角色知识库/资料链接或摘要 */
  knowledgeBase?: string;
  /** 角色记忆摘要，用于延续思考路径 */
  memory?: string;
  /** 指定模型 */
  model?: string;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  isBuiltIn: boolean;
  emoji?: string;
  color?: string;
  tags?: string[];
  emotionIntensity?: number;
  maxResponseLength?: number;
  knowledgeBase?: string;
  model?: string;
}

export interface RoleSelection {
  issue: string;
  selectedRoleIds: string[];
}

export interface DialogueItem {
  speaker_id: string;
  content: string;
  mood?: string;
  target_speaker_id?: string;
  is_key_point?: boolean;
  relation?: '支持' | '反对' | '补充' | '质疑';
}

export interface MeetingData {
  meeting_title: string;
  participants: Participant[];
  dialogue: DialogueItem[];
  meeting_background?: string;
  summary_model?: string;
  conclusion?: {
    verdict: string;
    risk_score: number;
  };
}

export interface SpeakerRoutingResponse {
  next_speaker_id: string;
  reason: string;
}

export interface MeetingRecord {
  id: string;
  meeting_title: string;
  meeting_background?: string;
  participants: Participant[];
  dialogue: DialogueItem[];
  created_at: string; // ISO 8601格式时间戳
  updated_at: string; // ISO 8601格式时间戳
  speech_count: number; // 发言数量
  role_count: number; // 角色数量
  status: '进行中' | '已结束';
  role_memory?: Record<string, { last_content: string; last_mood?: string; updated_at: string }>;
}
