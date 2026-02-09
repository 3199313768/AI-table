import type { Role } from '../types/meeting';
import type { ParticipantPosition } from '../types/meeting';

/** 内置角色定义（唯一数据源） */
export const BUILT_IN_ROLES: Role[] = [
  { id: 'host', name: '主持人', description: '把控节奏,抽取关键分歧,推动下一轮讨论', isBuiltIn: true, emoji: '🎤', color: 'blue', emotionIntensity: 2, maxResponseLength: 160 },
  { id: 'logic-reviewer', name: '逻辑审查者', description: '专注推理漏洞与隐藏前提,避免结论失真', isBuiltIn: true, emoji: '🔍', color: 'purple', emotionIntensity: 2, maxResponseLength: 180 },
  { id: 'realist', name: '现实主义者', description: '关注现实约束、资源与执行难点', isBuiltIn: true, emoji: '💼', color: 'gray', emotionIntensity: 3, maxResponseLength: 180 },
  { id: 'innovator', name: '创新者', description: '探索非常规路径,提出突破性设想', isBuiltIn: true, emoji: '💡', color: 'yellow', emotionIntensity: 4, maxResponseLength: 200 },
  { id: 'extremist', name: '极端立场者', description: '放大冲突,挑战共识,逼出隐含假设', isBuiltIn: true, emoji: '🔥', color: 'red', emotionIntensity: 5, maxResponseLength: 200 },
  { id: 'mediator', name: '和事佬', description: '缓和对立,寻找折中方案', isBuiltIn: true, emoji: '🕊', color: 'green', emotionIntensity: 2, maxResponseLength: 160 },
];

/** 角色 id 到展示配置（内置 + 常见自定义扩展） */
export const ROLE_TO_PARTICIPANT_CONFIG: Record<string, { emoji: string; color: string }> = {
  host: { emoji: '🎤', color: 'blue' },
  'logic-reviewer': { emoji: '🔍', color: 'purple' },
  realist: { emoji: '💼', color: 'gray' },
  innovator: { emoji: '💡', color: 'yellow' },
  extremist: { emoji: '🔥', color: 'red' },
  mediator: { emoji: '🕊', color: 'green' },
  jobs: { emoji: '🍎', color: 'slate' },
  leijun: { emoji: '📱', color: 'orange' },
};

/** 圆桌位置分配顺序 */
export const POSITION_ORDER: ParticipantPosition[] = ['top-left', 'bottom-left', 'top-right', 'bottom-right'];
