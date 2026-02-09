'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { MeetingData, Participant, DialogueItem, MeetingRecord, SpeakerRoutingResponse } from '../types/meeting';
import { useAppSettings } from '../context/AppSettingsContext';

const STORAGE_KEY = 'mirror-table-meeting-records';

interface RoundtableDiscussionProps {
  initialIssue: string;
  initialParticipants: Participant[];
  initialDialogue?: DialogueItem[]; // 从历史记录继续时的已有对话
  initialBackground?: string;
  onBack?: () => void;
}

// 情绪状态颜色映射
const moodColors: Record<string, string> = {
  平静: 'bg-blue-100 text-blue-700 border-blue-300',
  担忧: 'bg-orange-100 text-orange-700 border-orange-300',
  质疑: 'bg-gray-100 text-gray-700 border-gray-300',
  愤怒: 'bg-red-100 text-red-700 border-red-300',
  兴奋: 'bg-yellow-100 text-yellow-700 border-yellow-300',
  分析: 'bg-purple-100 text-purple-700 border-purple-300',
  认同: 'bg-green-100 text-green-700 border-green-300',
  不屑: 'bg-slate-100 text-slate-700 border-slate-300',
  追问: 'bg-cyan-100 text-cyan-700 border-cyan-300',
};

// 获取情绪颜色，默认返回灰色
function getMoodColor(mood?: string): string {
  if (!mood) return 'bg-gray-100 text-gray-700 border-gray-300';
  return moodColors[mood] || 'bg-gray-100 text-gray-700 border-gray-300';
}

// 获取角色颜色
function getColorForParticipant(color: string): string {
  const colorMap: Record<string, string> = {
    pink: '#ec4899',
    green: '#22c55e',
    slate: '#64748b',
    yellow: '#eab308',
    blue: '#3b82f6',
    purple: '#a855f7',
    gray: '#6b7280',
    red: '#ef4444',
    orange: '#f97316',
  };
  return colorMap[color] || '#6b7280';
}

/** 发言者展示名：用户追问显示「我」 */
function getSpeakerDisplayName(speakerId: string, participants: Participant[]): string {
  if (speakerId === 'user') return '我';
  const p = participants.find((x) => x.id === speakerId);
  return p?.name ?? speakerId;
}

function getTargetDisplayName(targetId: string | undefined, participants: Participant[]): string | null {
  if (!targetId) return null;
  const target = participants.find((p) => p.id === targetId);
  return target?.name ?? targetId;
}

function buildRoleMemory(dialogue: DialogueItem[]) {
  const memory: Record<string, { last_content: string; last_mood?: string; updated_at: string }> = {};
  const now = new Date().toISOString();
  for (const item of dialogue) {
    if (item.speaker_id === 'user') continue;
    if (typeof item.content !== 'string' || item.content.trim().length === 0) continue;
    memory[item.speaker_id] = {
      last_content: item.content,
      last_mood: item.mood,
      updated_at: now,
    };
  }
  return memory;
}

function attachRoleMemory(participants: Participant[], dialogue: DialogueItem[]): Participant[] {
  const memory = buildRoleMemory(dialogue);
  return participants.map((participant) => {
    const record = memory[participant.id];
    if (!record) return participant;
    const mood = record.last_mood ? `情绪：${record.last_mood}` : '情绪：未知';
    return {
      ...participant,
      memory: `上次发言：${record.last_content}\n${mood}`,
    };
  });
}

// 语音参数接口
interface SpeechSettings {
  rate: number; // 语速 0.1-10
  pitch: number; // 音调 0-2
  volume: number; // 音量 0-1
}

interface ApiLog {
  id: string;
  endpoint: string;
  model: string;
  status: 'success' | 'error';
  duration_ms: number;
  request_tokens: number;
  response_tokens: number;
  created_at: string;
  error?: string;
}

function estimateTokensFromText(text: string): number {
  return Math.max(1, Math.ceil(text.length / 2));
}

// 语音播放工具类
class SpeechPlayer {
  private synth: SpeechSynthesis | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private isPlaying = false;
  private settings: SpeechSettings = {
    rate: 1.0,
    pitch: 1.0,
    volume: 1.0,
  };
  private playStartTime: number = 0;
  private currentText: string = '';
  private currentParticipantIndex: number = 0;

  constructor(settings?: SpeechSettings) {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.synth = window.speechSynthesis;
    }
    if (settings) {
      this.settings = settings;
    }
  }

  // 更新语音设置
  updateSettings(settings: Partial<SpeechSettings>, onContinue?: (text: string, participantIndex: number) => void): void {
    const wasPlaying = this.isPlaying;
    const oldRate = this.settings.rate;

    this.settings = { ...this.settings, ...settings };

    // 如果正在播放，需要从当前位置继续播放
    if (wasPlaying && this.currentText && this.synth && onContinue) {
      const elapsedTime = (Date.now() - this.playStartTime) / 1000; // 已播放时间（秒）

      // 更精确的计算：根据语速和文本长度估算
      // 中文平均每个字符的播放时长约为0.15-0.2秒（在1.0语速下）
      // 考虑标点符号和空格，使用0.18秒作为平均值
      const avgCharDuration = 0.18; // 每个字符平均0.18秒（在1.0语速下）

      // 已播放的字符数 = 已播放时间 * 语速 / 平均字符时长
      const charsPlayed = Math.floor(elapsedTime * oldRate / avgCharDuration);

      // 确保不超过文本长度
      const safeCharsPlayed = Math.min(charsPlayed, this.currentText.length);

      // 获取剩余文本（从已播放位置开始）
      const remainingText = this.currentText.slice(safeCharsPlayed);

      if (remainingText.trim().length > 0) {
        // 停止当前播放
        this.synth.cancel();
        this.isPlaying = false;
        this.currentUtterance = null;

        // 短暂延迟后继续播放剩余部分，确保停止操作完成
        setTimeout(() => {
          onContinue(remainingText, this.currentParticipantIndex);
        }, 50);
      } else {
        // 如果已经播放完毕，直接停止
        this.stop();
      }
    }
  }

  // 获取当前设置
  getSettings(): SpeechSettings {
    return { ...this.settings };
  }

  // 获取可用的语音列表（优先中文语音）
  private getVoice(participantIndex: number): SpeechSynthesisVoice | null {
    if (!this.synth) return null;

    const voices = this.synth.getVoices();
    if (voices.length === 0) return null;

    // 优先选择中文语音
    const chineseVoices = voices.filter((voice) =>
      voice.lang.includes('zh') || voice.lang.includes('CN')
    );

    if (chineseVoices.length > 0) {
      // 根据角色索引选择不同的中文语音
      const selectedVoice = chineseVoices[participantIndex % chineseVoices.length];
      return selectedVoice;
    }

    // 如果没有中文语音，使用默认语音
    return voices[0];
  }

  // 播放语音
  speak(text: string, participantIndex: number, onEnd?: () => void): void {
    if (!this.synth) {
      console.warn('浏览器不支持语音合成');
      return;
    }

    // 停止当前播放
    this.stop();

    const utterance = new SpeechSynthesisUtterance(text);

    // 强制使用中文语言
    utterance.lang = 'zh-CN';

    // 设置语音参数
    const voice = this.getVoice(participantIndex);
    if (voice) {
      utterance.voice = voice;
      // 确保语音语言是中文
      if (!voice.lang.includes('zh') && !voice.lang.includes('CN')) {
        // 如果选择的语音不是中文，强制设置为中文语言
        utterance.lang = 'zh-CN';
      }
    } else {
      // 如果没有找到合适的语音，强制使用中文语言设置
      utterance.lang = 'zh-CN';
    }

    utterance.rate = this.settings.rate; // 语速
    utterance.pitch = this.settings.pitch; // 音调
    utterance.volume = this.settings.volume; // 音量

    // 播放完成回调
    if (onEnd) {
      utterance.onend = () => {
        this.isPlaying = false;
        onEnd();
      };
    } else {
      utterance.onend = () => {
        this.isPlaying = false;
      };
    }

    utterance.onerror = (event) => {
      console.error('语音播放错误:', event);
      this.isPlaying = false;
    };

    this.currentUtterance = utterance;
    this.isPlaying = true;
    this.currentText = text;
    this.currentParticipantIndex = participantIndex;
    this.playStartTime = Date.now();
    this.synth.speak(utterance);
  }

  // 停止播放
  stop(): void {
    if (this.synth && this.isPlaying) {
      this.synth.cancel();
      this.isPlaying = false;
      this.currentUtterance = null;
      this.currentText = '';
      this.playStartTime = 0;
    }
  }

  // 获取当前播放的文本（用于继续播放）
  getCurrentText(): string {
    return this.currentText;
  }

  // 获取当前播放的角色索引
  getCurrentParticipantIndex(): number {
    return this.currentParticipantIndex;
  }

  // 暂停播放（注意：某些浏览器可能不支持pause/resume）
  pause(): void {
    if (this.synth && this.isPlaying) {
      try {
        this.synth.pause();
      } catch (e) {
        // 如果不支持pause，则停止播放
        this.stop();
      }
    }
  }

  // 继续播放
  resume(): void {
    if (this.synth && this.isPlaying) {
      try {
        this.synth.resume();
      } catch (e) {
        // 如果不支持resume，忽略
        console.warn('浏览器不支持语音恢复功能');
      }
    }
  }

  // 检查是否正在播放
  getIsPlaying(): boolean {
    return this.isPlaying;
  }
}

// 计算角色在圆桌周围的圆形位置
function getCircularPosition(index: number, total: number, radius: number = 120) {
  const angle = (index * 2 * Math.PI) / total - Math.PI / 2; // 从顶部开始
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius;
  return { x, y };
}

function getNextSpeakerId(dialogueLength: number, participants: Participant[]) {
  if (participants.length === 0) return '';
  const participantIds = participants.map((p) => p.id);
  return participantIds[dialogueLength % participantIds.length];
}

// 新增：检测是否为移动端
function isMobileDevice() {
  if (typeof window === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

export default function RoundtableDiscussion({
  initialIssue,
  initialParticipants,
  initialDialogue = [],
  initialBackground = '',
  onBack,
}: RoundtableDiscussionProps) {
  // 获取meetingId和createdAt
  const getMeetingInfo = () => {
    let id: string;
    let createdAt: string = new Date().toISOString();

    if (initialDialogue.length > 0 && typeof window !== 'undefined') {
      // 从sessionStorage获取meetingId
      const continueId = sessionStorage.getItem('continue-meeting-id');
      if (continueId) {
        id = continueId;
        sessionStorage.removeItem('continue-meeting-id');

        // 从localStorage获取创建时间
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          try {
            const records = JSON.parse(stored) as MeetingRecord[];
            const matchingRecord = records.find((r) => r.id === id);
            if (matchingRecord) {
              createdAt = matchingRecord.created_at;
            }
          } catch (e) {
            console.error('Failed to find created_at:', e);
          }
        }
      } else {
        id = `meeting-${Date.now()}`;
      }
    } else {
      id = `meeting-${Date.now()}`;
    }

    return { id, createdAt };
  };

  const meetingInfo = getMeetingInfo();
  const meetingIdRef = useRef(meetingInfo.id);
  const [createdAt] = useState(meetingInfo.createdAt);
  const [meetingData, setMeetingData] = useState<MeetingData>({
    meeting_title: initialIssue,
    participants: initialParticipants,
    dialogue: initialDialogue,
    meeting_background: initialBackground,
  });
  const [currentStep, setCurrentStep] = useState(
    initialDialogue.length > 0 ? initialDialogue.length - 1 : -1
  ); // 如果有初始对话，显示最后一条

  // 初始化时，如果有初始对话，保存一次历史记录
  useEffect(() => {
    if (initialDialogue.length > 0 && meetingData.dialogue.length > 0) {
      saveMeetingRecord(meetingData);
    }
  }, []); // 只在组件挂载时执行一次
  const [isRequesting, setIsRequesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [isOffline, setIsOffline] = useState(false);
  const [estimatedTime, setEstimatedTime] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [userQuestion, setUserQuestion] = useState('');
  const [selectedNextSpeakerId, setSelectedNextSpeakerId] = useState('');
  const [questionTargetId, setQuestionTargetId] = useState('');
  const [isSpeechPlaying, setIsSpeechPlaying] = useState(false);
  const [showSpeechSettings, setShowSpeechSettings] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const [showSummary, setShowSummary] = useState(false);
  // 新增：音频上下文解锁状态
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const { summaryModel, tokenPrice, setSummaryModel, setTokenPrice } = useAppSettings();
  const [summary, setSummary] = useState<{
    key_points?: string[];
    consensus?: string[];
    suggestions?: string[];
    summary?: string;
  } | null>(null);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [apiLogs, setApiLogs] = useState<ApiLog[]>([]);
  const [showApiMonitor, setShowApiMonitor] = useState(false);
  const [showDialogueActions, setShowDialogueActions] = useState<number | null>(null);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [showEndMeetingModal, setShowEndMeetingModal] = useState(false);
  const [speechSettings, setSpeechSettings] = useState<SpeechSettings>({
    rate: 1.0,
    pitch: 1.0,
    volume: 1.0,
  });
  const speechPlayerRef = useRef<SpeechPlayer | null>(null);
  const currentPlayingContentRef = useRef<{ text: string; speakerIndex: number } | null>(null);
  const requestStartTimeRef = useRef<number | null>(null);
  const requestDurationsRef = useRef<number[]>([]);
  const lastRequestedSpeakerIdRef = useRef<string | null>(null);

  // New state for routing
  const [isRouting, setIsRouting] = useState(false);
  const [routingReason, setRoutingReason] = useState<string | null>(null);

  const keyPoints = useMemo(
    () => meetingData.dialogue.filter((item) => item.is_key_point),
    [meetingData.dialogue]
  );
  const relationGroups = useMemo(() => {
    const groups: Record<string, DialogueItem[]> = {};
    for (const item of meetingData.dialogue) {
      if (!item.relation) continue;
      if (!groups[item.relation]) groups[item.relation] = [];
      groups[item.relation].push(item);
    }
    return groups;
  }, [meetingData.dialogue]);

  // 保存历史记录
  const saveMeetingRecord = (data: MeetingData) => {
    if (typeof window === 'undefined') return;

    const record: MeetingRecord = {
      id: meetingIdRef.current,
      meeting_title: data.meeting_title,
      meeting_background: data.meeting_background,
      participants: data.participants,
      dialogue: data.dialogue,
      created_at: createdAt,
      updated_at: new Date().toISOString(),
      speech_count: data.dialogue.length,
      role_count: data.participants.length,
      status: '进行中',
      role_memory: buildRoleMemory(data.dialogue),
    };

    // 从localStorage读取现有记录
    const stored = localStorage.getItem(STORAGE_KEY);
    let records: MeetingRecord[] = [];

    if (stored) {
      try {
        records = JSON.parse(stored) as MeetingRecord[];
      } catch (e) {
        console.error('Failed to parse meeting records:', e);
      }
    }

    // 查找是否已存在相同ID的记录
    const existingIndex = records.findIndex((r) => r.id === meetingIdRef.current);

    if (existingIndex >= 0) {
      // 更新现有记录
      records[existingIndex] = record;
    } else {
      // 添加新记录
      records.push(record);
    }

    // 保存回localStorage
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  };

  // 从localStorage加载语音设置
  useEffect(() => {
    const stored = localStorage.getItem('mirror-table-speech-settings');
    if (stored) {
      try {
        const settings = JSON.parse(stored) as SpeechSettings;
        setSpeechSettings(settings);
      } catch (e) {
        console.error('Failed to load speech settings:', e);
      }
    }
  }, []);

  useEffect(() => {
    const storedLogs = localStorage.getItem('mirror-table-api-logs');
    if (storedLogs) {
      try {
        const parsed = JSON.parse(storedLogs) as ApiLog[];
        setApiLogs(parsed);
      } catch (e) {
        console.error('Failed to load api logs:', e);
      }
    }
  }, []);

  const appendApiLog = (entry: ApiLog) => {
    setApiLogs((prev) => {
      const updated = [entry, ...prev].slice(0, 50);
      localStorage.setItem('mirror-table-api-logs', JSON.stringify(updated));
      return updated;
    });
  };

  const saveTokenPrice = (value: string) => {
    setTokenPrice(value);
  };

  // 保存语音设置到localStorage
  const saveSpeechSettings = (settings: SpeechSettings) => {
    localStorage.setItem('mirror-table-speech-settings', JSON.stringify(settings));
    setSpeechSettings(settings);
    if (speechPlayerRef.current && continuePlayingRef.current) {
      // 传递继续播放的回调函数
      speechPlayerRef.current.updateSettings(settings, continuePlayingRef.current);
    }
  };

  // 初始化语音播放器
  useEffect(() => {
    if (typeof window !== 'undefined') {
      speechPlayerRef.current = new SpeechPlayer(speechSettings);

      // 等待语音列表加载完成
      const loadVoices = () => {
        if (window.speechSynthesis.getVoices().length > 0) {
          // 语音列表已加载
        }
      };

      window.speechSynthesis.onvoiceschanged = loadVoices;
      loadVoices(); // 立即尝试加载
    }

    // 组件卸载时停止播放
    return () => {
      if (speechPlayerRef.current) {
        speechPlayerRef.current.stop();
      }
    };
  }, []);

  // 当语音设置变化时更新播放器
  useEffect(() => {
    if (speechPlayerRef.current) {
      speechPlayerRef.current.updateSettings(speechSettings);
    }
  }, [speechSettings]);

  const currentDialogue = useMemo(() => {
    if (currentStep < 0 || currentStep >= meetingData.dialogue.length) {
      return null;
    }
    return meetingData.dialogue[currentStep];
  }, [currentStep, meetingData.dialogue]);

  const currentSpeaker = useMemo(() => {
    if (!currentDialogue) return null;
    return meetingData.participants.find((p) => p.id === currentDialogue.speaker_id);
  }, [currentDialogue, meetingData.participants]);

  // 获取当前发言角色的索引
  const currentSpeakerIndex = useMemo(() => {
    if (!currentSpeaker) return -1;
    return meetingData.participants.findIndex((p) => p.id === currentSpeaker.id);
  }, [currentSpeaker, meetingData.participants]);

  const canRequestNext = !isRequesting;

  // 继续播放剩余文本（使用useCallback确保引用稳定）
  const continuePlayingRef = useRef<((text: string, speakerIndex: number) => void) | null>(null);

  continuePlayingRef.current = (remainingText: string, speakerIndex: number) => {
    if (speechPlayerRef.current && remainingText && remainingText.trim().length > 0) {
      setIsSpeechPlaying(true);
      // 更新当前播放内容引用
      currentPlayingContentRef.current = {
        text: remainingText,
        speakerIndex: speakerIndex,
      };

      speechPlayerRef.current.speak(remainingText, speakerIndex, () => {
        setIsSpeechPlaying(false);
        currentPlayingContentRef.current = null;
      });
    } else {
      setIsSpeechPlaying(false);
      currentPlayingContentRef.current = null;
    }
  };

  // 当有新发言时，自动播放语音
  useEffect(() => {
    if (currentDialogue && currentSpeaker && speechPlayerRef.current && !showHistory) {
      const content = currentDialogue.content;
      if (content && content.trim().length > 0) {
        // 保存当前播放内容，用于参数调整时重新播放
        currentPlayingContentRef.current = {
          text: content,
          speakerIndex: currentSpeakerIndex,
        };

        setIsSpeechPlaying(true);
        speechPlayerRef.current.speak(content, currentSpeakerIndex, () => {
          setIsSpeechPlaying(false);
          currentPlayingContentRef.current = null;
        });
      }
    }

    // 清理函数：切换发言时停止之前的播放
    return () => {
      if (speechPlayerRef.current) {
        speechPlayerRef.current.stop();
        setIsSpeechPlaying(false);
        currentPlayingContentRef.current = null;
      }
    };
  }, [currentDialogue, currentSpeaker, currentSpeakerIndex, showHistory]);

  // 检查网络状态
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    setIsOffline(!navigator.onLine);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 计算预计等待时间
  const calculateEstimatedTime = () => {
    if (requestDurationsRef.current.length === 0) {
      return null;
    }
    const avgDuration = requestDurationsRef.current.reduce((a, b) => a + b, 0) / requestDurationsRef.current.length;
    return Math.ceil(avgDuration / 1000); // 转换为秒
  };

  // 格式化错误消息
  const formatErrorMessage = (error: string): string => {
    if (error.includes('Failed to fetch') || error.includes('NetworkError')) {
      return '网络连接失败，请检查网络设置';
    }
    if (error.includes('timeout') || error.includes('超时')) {
      return '请求超时，请稍后重试';
    }
    if (error.includes('502') || error.includes('503') || error.includes('504')) {
      return '服务器暂时无法响应，请稍后重试';
    }
    if (error.includes('401') || error.includes('403')) {
      if (error.includes('DEEPSEEK_API_KEY') || error.includes('platform.deepseek')) return error;
      return '认证失败，请检查API密钥配置';
    }
    if (error.includes('解析') || error.includes('JSON')) {
      return '数据解析失败，请重试';
    }
    return error || '发生未知错误，请重试';
  };

  // 获取当前时间
  const getCurrentTime = () => {
    const now = new Date();
    return `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
  };

  // 请求下一位发言（带重试机制）
  const handleNext = async (isRetry = false, overrideSpeakerId?: string) => {
    // 移动端音频解锁：在用户交互瞬间（请求开始前）播放一个静音片段
    if (isMobileDevice() && !audioUnlocked && typeof window !== 'undefined') {
      const emptyUtterance = new SpeechSynthesisUtterance('');
      emptyUtterance.volume = 0;
      window.speechSynthesis.speak(emptyUtterance);
      setAudioUnlocked(true);
    }

    let requestTokens = 0;
    let modelUsed = 'default';
    // 停止当前语音播放
    if (speechPlayerRef.current) {
      speechPlayerRef.current.stop();
      setIsSpeechPlaying(false);
    }

    if (!isRetry) {
      setError(null);
      setRetryCount(0);
    }

    // 检查网络状态
    if (!navigator.onLine) {
      setError('网络已断开，请检查网络连接');
      setIsOffline(true);
      return;
    }

    try {
      setIsRequesting(true);
      setIsOffline(false);
      requestStartTimeRef.current = Date.now();

      // 计算并显示预计等待时间
      const estimated = calculateEstimatedTime();
      if (estimated) {
        setEstimatedTime(estimated);
      }

      const computedNextSpeakerId = getNextSpeakerId(meetingData.dialogue.length, meetingData.participants);
      const nextSpeakerId = isRetry
        ? lastRequestedSpeakerIdRef.current ?? computedNextSpeakerId
        : overrideSpeakerId || computedNextSpeakerId;
      lastRequestedSpeakerIdRef.current = nextSpeakerId;
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 300000); // 300秒超时

      // Dynamic Routing Logic
      let routedSpeakerId = nextSpeakerId;
      const shouldUseRouter = !isRetry && !overrideSpeakerId && meetingData.dialogue.length > 0;

      if (shouldUseRouter) {
        setIsRouting(true);
        setRoutingReason(null);
        try {
           const routerRes = await fetch('/api/meeting/router', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              meeting_title: meetingData.meeting_title,
              meeting_background: meetingData.meeting_background,
              participants: meetingData.participants,
              dialogue: meetingData.dialogue,
            }),
            signal: controller.signal, 
          });
          
          if (routerRes.ok) {
            const routerData = await routerRes.json() as SpeakerRoutingResponse;
            if (routerData.next_speaker_id) {
               routedSpeakerId = routerData.next_speaker_id;
               setRoutingReason(routerData.reason || null);
               // Update the ref to correct current speaker tracking
               lastRequestedSpeakerIdRef.current = routedSpeakerId;
            }
          }
        } catch (e) {
          console.warn('Router failed, falling back to sequential:', e);
        } finally {
          setIsRouting(false);
        }
      }

      const participantsWithMemory = attachRoleMemory(meetingData.participants, meetingData.dialogue);
      const payload = {
        meeting_title: meetingData.meeting_title,
        meeting_background: meetingData.meeting_background,
        participants: participantsWithMemory,
        dialogue: meetingData.dialogue,
        next_speaker_id: routedSpeakerId,
      };
      requestTokens = estimateTokensFromText(JSON.stringify(payload));
      modelUsed = participantsWithMemory.find((p) => p.id === nextSpeakerId)?.model || 'default';


      const res = await fetch('/api/meeting/next', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        let errorMessage = text || `请求失败：${res.status}`;

        // 尝试解析JSON错误
        try {
          const errorJson = JSON.parse(text);
          errorMessage = errorJson.error || errorMessage;
        } catch {
          // 保持原错误消息
        }

        throw new Error(errorMessage);
      }

      const data = (await res.json()) as {
        speaker_id: string;
        content: string;
        mood?: string;
      };

      if (!data?.speaker_id || typeof data.content !== 'string') {
        throw new Error('后端返回格式不正确');
      }

      // 记录请求耗时
      let duration = 0;
      if (requestStartTimeRef.current) {
        duration = Date.now() - requestStartTimeRef.current;
        requestDurationsRef.current.push(duration);
        // 只保留最近10次的记录
        if (requestDurationsRef.current.length > 10) {
          requestDurationsRef.current.shift();
        }
      }

      const updatedData = {
        ...meetingData,
        dialogue: [
          ...meetingData.dialogue,
          { speaker_id: data.speaker_id, content: data.content, mood: data.mood },
        ],
      };

      setMeetingData(updatedData);
      setCurrentStep((prev) => prev + 1);
      setRetryCount(0);
      setEstimatedTime(null);
      setIsRequesting(false);
      requestStartTimeRef.current = null;
      // 保存历史记录
      saveMeetingRecord(updatedData);
      appendApiLog({
        id: `log-${Date.now()}`,
        endpoint: '/api/meeting/next',
        model: modelUsed,
        status: 'success',
        duration_ms: duration,
        request_tokens: requestTokens,
        response_tokens: estimateTokensFromText(data.content),
        created_at: new Date().toISOString(),
      });
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : '未知错误';
      const formattedError = formatErrorMessage(errorMessage);
      appendApiLog({
        id: `log-${Date.now()}`,
        endpoint: '/api/meeting/next',
        model: modelUsed,
        status: 'error',
        duration_ms: requestStartTimeRef.current ? Date.now() - requestStartTimeRef.current : 0,
        request_tokens: requestTokens,
        response_tokens: 0,
        created_at: new Date().toISOString(),
        error: formattedError,
      });
      if ((errorMessage.includes('Failed to fetch') || errorMessage.includes('NetworkError') || errorMessage.includes('aborted')) && retryCount < 3) {
        setRetryCount((prev) => prev + 1);
        setTimeout(() => {
          handleNext(true, overrideSpeakerId);
        }, 1000 * (retryCount + 1));
        setError(`${formattedError}，正在重试 (${retryCount + 1}/3)...`);
      } else {
        setError(formattedError);
        setIsRequesting(false);
        setEstimatedTime(null);
      }
      requestStartTimeRef.current = null;
    }
  };

  // 手动重试
  const handleRetry = () => {
    setRetryCount(0);
    handleNext(false, selectedNextSpeakerId || undefined);
  };

  // 控制语音播放
  const handleToggleSpeech = () => {
    if (!speechPlayerRef.current || !currentDialogue) return;

    if (isSpeechPlaying) {
      // 暂停或停止播放
      speechPlayerRef.current.stop();
      setIsSpeechPlaying(false);
      currentPlayingContentRef.current = null;
    } else {
      // 重新播放当前发言
      if (currentDialogue.content) {
        currentPlayingContentRef.current = {
          text: currentDialogue.content,
          speakerIndex: currentSpeakerIndex,
        };

        speechPlayerRef.current.speak(
          currentDialogue.content,
          currentSpeakerIndex,
          () => {
            setIsSpeechPlaying(false);
            currentPlayingContentRef.current = null;
          }
        );
        setIsSpeechPlaying(true);
      }
    }
  };

  // 停止语音播放
  const handleStopSpeech = () => {
    if (speechPlayerRef.current) {
      speechPlayerRef.current.stop();
      setIsSpeechPlaying(false);
      currentPlayingContentRef.current = null;
    }
  };

  // 提交追问
  const handleSubmitQuestion = async () => {
    if (!userQuestion.trim()) return;

    // 将用户问题添加到对话中
    const userDialogue: DialogueItem = {
      speaker_id: 'user',
      content: userQuestion.trim(),
      mood: 'question',
      target_speaker_id: questionTargetId || undefined,
    };

    const updatedData = {
      ...meetingData,
      dialogue: [...meetingData.dialogue, userDialogue],
    };

    setMeetingData(updatedData);

    // 保存历史记录
    saveMeetingRecord(updatedData);

    setUserQuestion('');
    setQuestionTargetId('');
    // 自动请求下一位发言
    setTimeout(() => {
      handleNext(false, questionTargetId || undefined);
    }, 500);
  };

  // 结束会议：更新记录状态并返回
  const handleEndMeetingConfirm = () => {
    const stored = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (stored && meetingIdRef.current) {
      try {
        const records = JSON.parse(stored) as MeetingRecord[];
        const idx = records.findIndex((r) => r.id === meetingIdRef.current);
        if (idx >= 0) {
          records[idx] = { ...records[idx], status: '已结束', updated_at: new Date().toISOString() };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
        }
      } catch (e) {
        console.error('Failed to update meeting status:', e);
      }
    }
    setShowEndMeetingModal(false);
    if (onBack) onBack();
  };

  // 构建Markdown格式
  const buildMarkdown = (data: MeetingData): string => {
    const lines: string[] = [];
    lines.push(`# ${data.meeting_title}`);
    lines.push('');
    lines.push('## 参与者');
    for (const p of data.participants) {
      lines.push(`- ${p.name} (${p.emoji})`);
    }
    lines.push('');
    lines.push('## 对话记录');
    for (const item of data.dialogue) {
      const speakerName = getSpeakerDisplayName(item.speaker_id, data.participants);
      const mood = item.mood ? `【${item.mood}】` : '';
      lines.push(`### ${speakerName}${mood}`);
      lines.push(item.content);
      lines.push('');
    }
    if (data.conclusion) {
      lines.push('## 结论');
      lines.push(`- 建议: ${data.conclusion.verdict}`);
      lines.push(`- 风险评分: ${data.conclusion.risk_score}`);
    }
    lines.push('');
    lines.push(`---`);
    lines.push(`生成时间: ${new Date().toLocaleString('zh-CN')}`);
    return lines.join('\n');
  };

  // 下载文本文件
  const downloadText = (filename: string, text: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  // 导出为JSON
  const handleExportJson = () => {
    const filename = `meeting-${meetingData.meeting_title.replace(/[^\w\s]/gi, '')}-${Date.now()}.json`;
    downloadText(filename, JSON.stringify(meetingData, null, 2), 'application/json;charset=utf-8');
    setShowExportMenu(false);
  };

  // 导出为Markdown
  const handleExportMarkdown = () => {
    const filename = `meeting-${meetingData.meeting_title.replace(/[^\w\s]/gi, '')}-${Date.now()}.md`;
    downloadText(filename, buildMarkdown(meetingData), 'text/markdown;charset=utf-8');
    setShowExportMenu(false);
  };

  // 生成会议总结
  const handleGenerateSummary = async () => {
    if (meetingData.dialogue.length === 0) {
      alert('暂无对话记录，无法生成总结');
      return;
    }

    setIsGeneratingSummary(true);
    setError(null);

    try {
      const payload = {
        ...meetingData,
        summary_model: summaryModel || undefined,
      };
      const requestTokens = estimateTokensFromText(JSON.stringify(payload));
      const modelUsed = summaryModel || 'default';
      const startTime = Date.now();
      const res = await fetch('/api/meeting/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(text || `请求失败：${res.status}`);
      }

      const data = await res.json();
      setSummary(data);
      setShowSummary(true);
      appendApiLog({
        id: `log-${Date.now()}`,
        endpoint: '/api/meeting/summary',
        model: modelUsed,
        status: 'success',
        duration_ms: Date.now() - startTime,
        request_tokens: requestTokens,
        response_tokens: estimateTokensFromText(JSON.stringify(data)),
        created_at: new Date().toISOString(),
      });
    } catch (e) {
      appendApiLog({
        id: `log-${Date.now()}`,
        endpoint: '/api/meeting/summary',
        model: summaryModel || 'default',
        status: 'error',
        duration_ms: 0,
        request_tokens: 0,
        response_tokens: 0,
        created_at: new Date().toISOString(),
        error: e instanceof Error ? e.message : '生成总结失败',
      });
      setError(e instanceof Error ? e.message : '生成总结失败');
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  // 重新生成某条发言
  const handleRegenerateDialogue = async (dialogueIndex: number) => {
    if (dialogueIndex < 0 || dialogueIndex >= meetingData.dialogue.length) {
      return;
    }

    setIsRegenerating(true);
    setError(null);
    setShowDialogueActions(null);

    try {
      const dialogueToRegenerate = meetingData.dialogue[dialogueIndex];
      const dialogueBefore = meetingData.dialogue.slice(0, dialogueIndex);
      const participantsWithMemory = attachRoleMemory(meetingData.participants, dialogueBefore);
      const payload = {
        meeting_title: meetingData.meeting_title,
        meeting_background: meetingData.meeting_background,
        participants: participantsWithMemory,
        dialogue: dialogueBefore,
        next_speaker_id: dialogueToRegenerate.speaker_id,
      };
      const requestTokens = estimateTokensFromText(JSON.stringify(payload));
      const modelUsed = participantsWithMemory.find((p) => p.id === dialogueToRegenerate.speaker_id)?.model || 'default';

      const res = await fetch('/api/meeting/next', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(text || `请求失败：${res.status}`);
      }

      const data = (await res.json()) as {
        speaker_id: string;
        content: string;
        mood?: string;
      };

      // 替换该条对话
      const updatedDialogue = [...meetingData.dialogue];
      updatedDialogue[dialogueIndex] = {
        speaker_id: data.speaker_id,
        content: data.content,
        mood: data.mood,
      };

      const updatedData = {
        ...meetingData,
        dialogue: updatedDialogue,
      };

      setMeetingData(updatedData);
      saveMeetingRecord(updatedData);
      appendApiLog({
        id: `log-${Date.now()}`,
        endpoint: '/api/meeting/next',
        model: modelUsed,
        status: 'success',
        duration_ms: 0,
        request_tokens: requestTokens,
        response_tokens: estimateTokensFromText(data.content),
        created_at: new Date().toISOString(),
      });
    } catch (e) {
      appendApiLog({
        id: `log-${Date.now()}`,
        endpoint: '/api/meeting/next',
        model: 'default',
        status: 'error',
        duration_ms: 0,
        request_tokens: 0,
        response_tokens: 0,
        created_at: new Date().toISOString(),
        error: e instanceof Error ? e.message : '重新生成失败',
      });
      setError(e instanceof Error ? e.message : '重新生成失败');
    } finally {
      setIsRegenerating(false);
    }
  };

  // 跳过当前角色（直接跳到下一位）
  const handleSkipCurrentSpeaker = () => {
    if (!isRequesting) {
      handleNext(false, selectedNextSpeakerId || undefined);
    }
  };

  // 删除某条对话
  const handleDeleteDialogue = (dialogueIndex: number) => {
    if (!confirm('确定要删除这条发言吗？')) {
      return;
    }

    const updatedDialogue = meetingData.dialogue.filter((_, idx) => idx !== dialogueIndex);
    const updatedData = {
      ...meetingData,
      dialogue: updatedDialogue,
    };

    setMeetingData(updatedData);
    setCurrentStep(Math.max(0, currentStep - 1));
    saveMeetingRecord(updatedData);
    setShowDialogueActions(null);
  };

  const handleToggleKeyPoint = (dialogueIndex: number) => {
    const updatedDialogue = [...meetingData.dialogue];
    const target = updatedDialogue[dialogueIndex];
    if (!target) return;
    updatedDialogue[dialogueIndex] = {
      ...target,
      is_key_point: !target.is_key_point,
    };
    const updatedData = { ...meetingData, dialogue: updatedDialogue };
    setMeetingData(updatedData);
    saveMeetingRecord(updatedData);
  };

  const handleSetRelation = (dialogueIndex: number, relation: DialogueItem['relation']) => {
    const updatedDialogue = [...meetingData.dialogue];
    const target = updatedDialogue[dialogueIndex];
    if (!target) return;
    updatedDialogue[dialogueIndex] = {
      ...target,
      relation,
    };
    const updatedData = { ...meetingData, dialogue: updatedDialogue };
    setMeetingData(updatedData);
    saveMeetingRecord(updatedData);
  };

  // 点击外部关闭导出菜单
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showExportMenu && !(event.target as Element).closest('.relative')) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showExportMenu]);

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-gray-100 w-full max-w-md md:max-w-xl lg:max-w-2xl mx-auto">
      {/* 结束会议确认弹层 */}
      {showEndMeetingModal && (
        <div className="fixed inset-0 z-60 flex items-end justify-center bg-black/50" role="dialog" aria-modal="true" aria-labelledby="end-meeting-title">
          <div className="w-full max-w-md bg-white rounded-t-2xl shadow-xl px-4 pt-6 pb-8 safe-area-pb">
            <h2 id="end-meeting-title" className="text-lg font-semibold text-gray-900 mb-2">结束会议</h2>
            <p className="text-sm text-gray-600 mb-6">本场记录已自动保存，可在个人中心查看或继续讨论。</p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowEndMeetingModal(false)}
                className="flex-1 py-3 rounded-lg border border-gray-300 text-gray-700 font-medium hover:bg-gray-50"
              >
                取消
              </button>
              <button
                onClick={handleEndMeetingConfirm}
                className="flex-1 py-3 rounded-lg bg-gray-600 text-white font-medium hover:bg-gray-700"
              >
                结束并返回
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 顶部导航栏 */}
      <div className="sticky top-0 z-50 bg-white border-b border-gray-200 px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between shadow-sm safe-area-pt">
        {onBack && (
          <button onClick={onBack} className="text-gray-600">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
        )}
        <div className="text-sm sm:text-base font-semibold text-gray-900">圆桌讨论</div>
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={() => setShowSpeechSettings(!showSpeechSettings)}
            className="text-gray-600 hover:text-gray-900 p-2 -m-2 touch-target-min"
            title="语音设置"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
            </svg>
          </button>
          <div className="relative">
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="text-gray-600 hover:text-gray-900 p-2 -m-2 touch-target-min"
              title="导出会议"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </button>
            {showExportMenu && (
              <div className="absolute right-0 mt-2 w-40 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50">
                <button
                  onClick={handleExportJson}
                  className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  导出为 JSON
                </button>
                <button
                  onClick={handleExportMarkdown}
                  className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  导出为 Markdown
                </button>
              </div>
            )}
          </div>
          <div className="w-8 h-8 rounded-full bg-gray-300"></div>
        </div>
      </div>

      {/* 主内容区 */}
      <div className="px-3 sm:px-4 pt-3 sm:pt-4 pb-24 safe-area-inset-bottom">
        {/* 语音设置面板 */}
        {showSpeechSettings && (
          <div className="mb-4 bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="text-sm font-semibold text-gray-900">语音参数配置</div>
              <button
                onClick={() => setShowSpeechSettings(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* 语速设置 */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-gray-700">语速</label>
                <span className="text-sm text-gray-600">{speechSettings.rate.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.0"
                step="0.1"
                value={speechSettings.rate}
                onChange={(e) => {
                  const newSettings = { ...speechSettings, rate: parseFloat(e.target.value) };
                  saveSpeechSettings(newSettings);
                }}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>0.5x</span>
                <span>1.0x</span>
                <span>2.0x</span>
              </div>
            </div>

            {/* 音调设置 */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-gray-700">音调</label>
                <span className="text-sm text-gray-600">{speechSettings.pitch.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.0"
                step="0.1"
                value={speechSettings.pitch}
                onChange={(e) => {
                  const newSettings = { ...speechSettings, pitch: parseFloat(e.target.value) };
                  saveSpeechSettings(newSettings);
                }}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>0.5</span>
                <span>1.0</span>
                <span>2.0</span>
              </div>
            </div>

            {/* 音量设置 */}
            <div className="mb-2">
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-gray-700">音量</label>
                <span className="text-sm text-gray-600">{Math.round(speechSettings.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={speechSettings.volume}
                onChange={(e) => {
                  const newSettings = { ...speechSettings, volume: parseFloat(e.target.value) };
                  saveSpeechSettings(newSettings);
                }}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>0%</span>
                <span>50%</span>
                <span>100%</span>
              </div>
            </div>

            {/* 重置按钮 */}
            <button
              onClick={() => {
                const defaultSettings: SpeechSettings = { rate: 1.0, pitch: 1.0, volume: 1.0 };
                saveSpeechSettings(defaultSettings);
              }}
              className="mt-3 w-full py-2 text-sm text-gray-600 hover:text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              重置为默认值
            </button>
          </div>
        )}

        {/* 讨论主题 */}
        <div className="text-center mb-4">
          <div className="text-base sm:text-lg font-semibold text-gray-900">{meetingData.meeting_title}</div>
        </div>

        {/* 圆桌现场 */}
        <div className="relative mb-6">
          <div className="text-sm font-medium text-gray-700 mb-3 text-center">圆桌现场</div>
          <div className="relative w-full aspect-square max-w-[240px] sm:max-w-[280px] lg:max-w-md mx-auto">
            {/* 中心圆桌 */}
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-20 h-20 sm:w-24 sm:h-24 lg:w-40 lg:h-40 rounded-full bg-linear-to-br from-amber-600 to-amber-800 border-4 border-amber-900 shadow-lg"></div>

            {/* 角色头像 */}
            {meetingData.participants.map((participant, index) => {
              const isActive = currentSpeaker?.id === participant.id;
              const isGenerating = isRequesting && getNextSpeakerId(meetingData.dialogue.length, meetingData.participants) === participant.id;
              // 移动端使用更紧凑的半径 (65px)，桌面端保持 90px
              const radius = typeof window !== 'undefined' && window.innerWidth < 640 ? 65 : 90;
              const position = getCircularPosition(index, meetingData.participants.length, radius);
              const initial = participant.name.charAt(0).toUpperCase();
              const bgColor = getColorForParticipant(participant.color);

              return (
                <div
                  key={participant.id}
                  className="absolute"
                  style={{
                    top: '50%',
                    left: '50%',
                    transform: `translate(calc(-50% + ${position.x}px), calc(-50% + ${position.y}px))`,
                  }}
                >
                  <div className="flex flex-col items-center">
                    {/* 编号 */}
                    <div className="text-xs font-bold text-gray-600 mb-1">{index + 1}</div>
                    {/* 头像 */}
                    <div
                      className={`w-10 h-10 sm:w-12 sm:h-12 lg:w-14 lg:h-14 rounded-full flex items-center justify-center text-sm sm:text-base lg:text-lg font-bold text-white border-4 transition-all ${isActive
                          ? 'ring-4 ring-green-400 ring-offset-2 border-white shadow-lg scale-110 z-10'
                          : isGenerating
                            ? 'ring-4 ring-blue-400 ring-offset-2 border-white shadow-lg scale-105 z-10 animate-pulse'
                            : 'border-gray-300 opacity-70'
                        }`}
                      style={{
                        backgroundColor: bgColor,
                      }}
                    >
                      {participant.emoji || initial}
                    </div>
                    {/* 角色名称 */}
                    <div className="text-[11px] sm:text-xs font-medium text-gray-700 mt-1 text-center max-w-[70px] truncate">
                      {participant.name}
                    </div>
                    {/* 生成中提示 */}
                    {isGenerating && (
                      <div className="text-xs text-blue-600 mt-1 animate-pulse">生成中...</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 当前发言区域或对话历史 */}
        {!showHistory ? (
          <div className="mb-6">
            {/* Routing Reason Toast */}
            {routingReason && (
              <div className="mb-4 bg-indigo-50 border border-indigo-200 text-indigo-800 px-4 py-3 rounded-lg flex items-start gap-3 animate-fade-in-down shadow-sm">
                <svg className="w-5 h-5 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div>
                   <div className="font-semibold text-sm">局势分析</div>
                   <div className="text-sm">{routingReason}</div>
                </div>
              </div>
            )}

            {isRouting ? (
                 /* 路由分析状态 */
              <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm" role="status" aria-live="polite">
                <div className="flex items-center gap-3 mb-3">
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-indigo-500"></div>
                  <div className="text-sm font-medium text-gray-700">正在分析局势...</div>
                </div>
                <div className="text-xs text-gray-500 ml-8">AI 导演正在裁决下一位发言人</div>
              </div>
            ) : isRequesting ? (
              /* 加载状态 */
              <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm" role="status" aria-live="polite">
                <div className="flex items-center gap-3 mb-3">
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-500"></div>
                  <div className="text-sm font-medium text-gray-700">正在生成发言...</div>
                </div>
                {estimatedTime && (
                  <div className="text-xs text-gray-500 ml-8">预计等待时间：约 {estimatedTime} 秒</div>
                )}
                <div className="mt-4 space-y-2">
                  <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-500 rounded-full animate-pulse" style={{ width: '60%' }}></div>
                  </div>
                </div>
              </div>
            ) : currentDialogue && (currentSpeaker || currentDialogue.speaker_id === 'user') ? (
              <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
                {/* 角色名称和情绪状态 */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="text-base sm:text-lg font-semibold text-gray-900" aria-live="polite">
                      {getSpeakerDisplayName(currentDialogue.speaker_id, meetingData.participants)}
                    </div>
                    {currentDialogue.speaker_id === 'user' && currentDialogue.target_speaker_id && (
                      <span className="px-2 py-0.5 rounded-full text-xs bg-blue-50 text-blue-700 border border-blue-200">
                        指向：{getTargetDisplayName(currentDialogue.target_speaker_id, meetingData.participants)}
                      </span>
                    )}
                    {/* 语音播放控制按钮（仅角色发言时显示） */}
                    {currentSpeaker && (
                      <>
                        <button
                          onClick={handleToggleSpeech}
                          className="p-1.5 rounded-full hover:bg-gray-100 transition-colors"
                          title={isSpeechPlaying ? '暂停语音' : '播放语音'}
                        >
                          {isSpeechPlaying ? (
                            <svg className="w-5 h-5 text-blue-500" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                            </svg>
                          ) : (
                            <svg className="w-5 h-5 text-blue-500" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
                            </svg>
                          )}
                        </button>
                        <button
                          onClick={handleStopSpeech}
                          className="p-1.5 rounded-full hover:bg-gray-100 transition-colors"
                          title="停止语音"
                        >
                          <svg className="w-5 h-5 text-gray-500" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8 7a1 1 0 012 0v6a1 1 0 11-2 0V7zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V7z" clipRule="evenodd" />
                          </svg>
                        </button>
                      </>
                    )}
                  </div>
                  {currentDialogue.mood && (
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-medium border ${getMoodColor(
                        currentDialogue.mood
                      )}`}
                    >
                      {currentDialogue.mood}
                    </span>
                  )}
                </div>
                {/* 发言内容（无障碍：读屏可获知当前朗读内容） */}
                <div className="text-base text-gray-700 leading-relaxed whitespace-pre-wrap" role="status" aria-live="polite" aria-atomic="true">
                  {currentDialogue.content}
                </div>
              </div>
            ) : meetingData.dialogue.length === 0 ? (
              <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm text-center text-gray-500">
                点击"下一位"开始讨论
              </div>
            ) : (
              <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm text-center text-gray-500">
                讨论已结束，请查看历史记录
              </div>
            )}

            {/* 错误提示 */}
            {error && (
              <div className="mt-3 bg-red-50 border border-red-200 rounded-lg p-3">
                <div className="flex items-start gap-2">
                  <svg className="w-5 h-5 text-red-500 shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                  </svg>
                  <div className="flex-1">
                    <div className="text-sm text-red-700 font-medium mb-1">出错了</div>
                    <div className="text-sm text-red-600">{error}</div>
                    {isOffline && (
                      <div className="text-xs text-red-500 mt-1">请检查网络连接</div>
                    )}
                  </div>
                </div>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={handleRetry}
                    className="flex-1 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
                  >
                    重试
                  </button>
                  {retryCount > 0 && (
                    <button
                      onClick={() => {
                        setError(null);
                        setRetryCount(0);
                      }}
                      className="px-4 py-2 text-sm font-medium text-red-600 bg-red-100 rounded-lg hover:bg-red-200 transition-colors"
                    >
                      取消
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 会议进程可视化 */}
            {(keyPoints.length > 0 || Object.keys(relationGroups).length > 0) && (
              <div className="mt-4 bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
                <div className="text-sm font-semibold text-gray-900 mb-3">会议进程</div>
                {keyPoints.length > 0 && (
                  <div className="mb-3">
                    <div className="text-xs font-medium text-gray-600 mb-2">重点标记</div>
                    <div className="space-y-2">
                      {keyPoints.slice(-6).map((item, idx) => (
                        <div key={`${item.speaker_id}-${idx}`} className="text-xs text-gray-700">
                          <span className="font-medium">
                            {getSpeakerDisplayName(item.speaker_id, meetingData.participants)}：
                          </span>
                          <span className="ml-1">{item.content}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {Object.keys(relationGroups).length > 0 && (
                  <div>
                    <div className="text-xs font-medium text-gray-600 mb-2">论点关系</div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-gray-700">
                      {Object.entries(relationGroups).map(([relation, items]) => (
                        <div key={relation} className="bg-gray-50 rounded-lg p-2">
                          <div className="font-medium text-gray-800 mb-1">{relation}</div>
                          <div className="space-y-1">
                            {items.slice(-3).map((item, idx) => (
                              <div key={`${relation}-${idx}`} className="text-[11px] text-gray-600">
                                {getSpeakerDisplayName(item.speaker_id, meetingData.participants)}：{item.content}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 操作按钮 */}
            {!showHistory && (
              <div className="flex flex-col gap-3 mt-4">
                <div className="flex items-center gap-2">
                  <label className="text-xs text-gray-600">指定下一位发言</label>
                  <select
                    value={selectedNextSpeakerId}
                    onChange={(e) => setSelectedNextSpeakerId(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white text-gray-700"
                  >
                    <option value="">自动轮转</option>
                    {meetingData.participants.map((participant) => (
                      <option key={participant.id} value={participant.id}>
                        {participant.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    onClick={() => handleNext(false, selectedNextSpeakerId || undefined)}
                    disabled={isRequesting || isRouting}
                    className="flex-1 py-3 rounded-lg bg-blue-500 text-white font-semibold hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isRequesting ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        <span>生成中...</span>
                      </>
                    ) : (
                      '下一位'
                    )}
                  </button>
                  <button
                    onClick={() => setShowEndMeetingModal(true)}
                    className="flex-1 sm:flex-none px-6 py-3 rounded-lg bg-gray-500 text-white font-semibold hover:bg-gray-600 transition-colors"
                  >
                    结束会议
                  </button>
                </div>
                {meetingData.dialogue.length > 0 && (
                  <button
                    onClick={handleSkipCurrentSpeaker}
                    disabled={isRequesting}
                    className="w-full py-2 text-sm text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
                    title="直接生成下一位角色发言"
                  >
                    直接生成下一位
                  </button>
                )}
              </div>
            )}

            {/* 继续追问输入框 */}
            {!showHistory && (
              <div className="mt-4">
                <div className="flex items-center gap-2 mb-2">
                  <label className="text-xs text-gray-600">指定回答角色</label>
                  <select
                    value={questionTargetId}
                    onChange={(e) => setQuestionTargetId(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white text-gray-700"
                  >
                    <option value="">不限</option>
                    {meetingData.participants.map((participant) => (
                      <option key={participant.id} value={participant.id}>
                        {participant.name}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  value={userQuestion}
                  onChange={(e) => setUserQuestion(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter') {
                      handleSubmitQuestion();
                    }
                  }}
                  placeholder="继续追问"
                  className="w-full px-4 py-3 rounded-lg border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <div className="text-xs text-gray-500 mt-1">补充条件或提出新的追问</div>
              </div>
            )}
          </div>
        ) : (
          /* 对话历史记录 */
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-medium text-gray-700">对话记录 (最新在上)</div>
              {userQuestion.trim() && (
                <button
                  onClick={handleSubmitQuestion}
                  className="px-4 py-2 rounded-lg bg-blue-500 text-white text-sm font-medium hover:bg-blue-600 transition-colors"
                >
                  提交追问
                </button>
              )}
            </div>
            {/* 追问输入框（在历史记录页面） */}
            <div className="mb-3">
              <div className="flex items-center gap-2 mb-2">
                <label className="text-xs text-gray-600">指定回答角色</label>
                <select
                  value={questionTargetId}
                  onChange={(e) => setQuestionTargetId(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white text-gray-700"
                >
                  <option value="">不限</option>
                  {meetingData.participants.map((participant) => (
                    <option key={participant.id} value={participant.id}>
                      {participant.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={userQuestion}
                onChange={(e) => setUserQuestion(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === 'Enter') {
                    handleSubmitQuestion();
                  }
                }}
                placeholder="继续追问"
                className="w-full px-4 py-3 rounded-lg border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm max-h-96 overflow-y-auto">
              {meetingData.dialogue.length === 0 ? (
                <div className="text-center text-gray-500 py-8">暂无对话记录</div>
              ) : (
                <div className="space-y-4">
                  {[...meetingData.dialogue].reverse().map((item, idx) => {
                    const displayIndex = meetingData.dialogue.length - idx;
                    const originalIndex = meetingData.dialogue.length - idx - 1;
                    const displayName = getSpeakerDisplayName(item.speaker_id, meetingData.participants);
                    return (
                      <div key={`${item.speaker_id}-${idx}`} className="border-b border-gray-100 pb-3 last:border-0">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-500">#{displayIndex}</span>
                            <span className="text-sm font-semibold text-gray-900">{displayName}</span>
                            {item.is_key_point && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] bg-amber-50 text-amber-700 border border-amber-200">
                                重点
                              </span>
                            )}
                            {item.relation && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] bg-gray-50 text-gray-700 border border-gray-200">
                                {item.relation}
                              </span>
                            )}
                            {item.speaker_id === 'user' && item.target_speaker_id && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] bg-blue-50 text-blue-700 border border-blue-200">
                                指向：{getTargetDisplayName(item.target_speaker_id, meetingData.participants)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {item.mood && (
                              <span
                                className={`px-2 py-1 rounded-full text-xs font-medium border ${getMoodColor(
                                  item.mood
                                )}`}
                              >
                                {item.mood}
                              </span>
                            )}
                            <button
                              onClick={() => setShowDialogueActions(showDialogueActions === originalIndex ? null : originalIndex)}
                              className="text-gray-400 hover:text-gray-600"
                              title="操作"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                              </svg>
                            </button>
                          </div>
                        </div>
                        {showDialogueActions === originalIndex && (
                          <div className="mb-2 flex gap-2">
                            <button
                              onClick={() => handleRegenerateDialogue(originalIndex)}
                              disabled={isRegenerating}
                              className="px-3 py-1 text-xs font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors disabled:opacity-50"
                            >
                              {isRegenerating ? '重新生成中...' : '重新生成'}
                            </button>
                            <button
                              onClick={() => handleToggleKeyPoint(originalIndex)}
                              className="px-3 py-1 text-xs font-medium text-amber-600 bg-amber-50 rounded-lg hover:bg-amber-100 transition-colors"
                            >
                              {item.is_key_point ? '取消重点' : '标记重点'}
                            </button>
                            <select
                              value={item.relation ?? ''}
                              onChange={(e) => handleSetRelation(originalIndex, e.target.value as DialogueItem['relation'])}
                              className="px-2 py-1 text-xs rounded-lg border border-gray-200 bg-white text-gray-700"
                            >
                              <option value="">关系标签</option>
                              <option value="支持">支持</option>
                              <option value="反对">反对</option>
                              <option value="补充">补充</option>
                              <option value="质疑">质疑</option>
                            </select>
                            <button
                              onClick={() => handleDeleteDialogue(originalIndex)}
                              className="px-3 py-1 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                            >
                              删除
                            </button>
                          </div>
                        )}
                        <div className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                          {item.content}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 会议总结区域 */}
        {showSummary && summary && (
          <div className="mb-6 bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="text-lg font-semibold text-gray-900">会议总结</div>
              <button
                onClick={() => setShowSummary(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* 总体总结 */}
            {summary.summary && (
              <div className="mb-4">
                <div className="text-sm font-medium text-gray-700 mb-2">总体总结</div>
                <div className="text-sm text-gray-600 leading-relaxed">{summary.summary}</div>
              </div>
            )}

            {/* 关键分歧点 */}
            {summary.key_points && summary.key_points.length > 0 && (
              <div className="mb-4">
                <div className="text-sm font-medium text-gray-700 mb-2">关键分歧点</div>
                <ul className="space-y-2">
                  {summary.key_points.map((point, idx) => (
                    <li key={idx} className="text-sm text-gray-600 leading-relaxed flex items-start">
                      <span className="text-red-500 mr-2">•</span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* 共识点 */}
            {summary.consensus && summary.consensus.length > 0 && (
              <div className="mb-4">
                <div className="text-sm font-medium text-gray-700 mb-2">共识点</div>
                <ul className="space-y-2">
                  {summary.consensus.map((point, idx) => (
                    <li key={idx} className="text-sm text-gray-600 leading-relaxed flex items-start">
                      <span className="text-green-500 mr-2">✓</span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* 建议 */}
            {summary.suggestions && summary.suggestions.length > 0 && (
              <div className="mb-2">
                <div className="text-sm font-medium text-gray-700 mb-2">建议</div>
                <ul className="space-y-2">
                  {summary.suggestions.map((suggestion, idx) => (
                    <li key={idx} className="text-sm text-gray-600 leading-relaxed flex items-start">
                      <span className="text-blue-500 mr-2">→</span>
                      <span>{suggestion}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* API 监控 */}
        <div className="mb-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium text-gray-700">API 监控</div>
            <button
              onClick={() => setShowApiMonitor(!showApiMonitor)}
              className="text-xs text-blue-600 hover:text-blue-700"
              aria-expanded={showApiMonitor}
            >
              {showApiMonitor ? '收起' : '展开'}
            </button>
          </div>
          {showApiMonitor && (
            <div className="mt-2 bg-white rounded-lg border border-gray-200 p-3 shadow-sm">
              <div className="flex items-center gap-2 mb-3">
                <label className="text-xs text-gray-600">单价(每千tokens)</label>
                <input
                  type="text"
                  value={tokenPrice}
                  onChange={(e) => saveTokenPrice(e.target.value)}
                  placeholder="例如：0.002"
                  className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white text-gray-700"
                />
              </div>
              {apiLogs.length === 0 ? (
                <div className="text-xs text-gray-500">暂无调用记录</div>
              ) : (
                <div className="space-y-2">
                  {apiLogs.slice(0, 6).map((log) => {
                    const totalTokens = log.request_tokens + log.response_tokens;
                    const price = parseFloat(tokenPrice);
                    const cost = Number.isFinite(price) ? ((totalTokens / 1000) * price).toFixed(4) : '--';
                    return (
                      <div key={log.id} className="text-xs text-gray-700 border border-gray-100 rounded-lg p-2">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{log.endpoint}</span>
                          <span className={log.status === 'success' ? 'text-green-600' : 'text-red-600'}>
                            {log.status === 'success' ? '成功' : '失败'}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-gray-600">
                          模型：{log.model} · 耗时：{log.duration_ms}ms · tokens：{totalTokens} · 费用：{cost}
                        </div>
                        {log.error && (
                          <div className="mt-1 text-[11px] text-red-500">错误：{log.error}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 切换视图按钮和生成总结按钮 */}
        <div className="mb-3 flex items-center gap-2">
          <label className="text-xs text-gray-600">总结模型</label>
          <select
            value={summaryModel}
            onChange={(e) => setSummaryModel(e.target.value)}
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white text-gray-700"
          >
            <option value="">默认</option>
            <option value="deepseek-chat">deepseek-chat</option>
            <option value="deepseek-reasoner">deepseek-reasoner</option>
          </select>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="flex-1 py-2 rounded-lg bg-gray-200 text-gray-700 font-medium hover:bg-gray-300 transition-colors"
            aria-pressed={showHistory}
          >
            {showHistory ? '返回发言' : '查看历史'}
          </button>
          {meetingData.dialogue.length > 0 && (
            <button
              onClick={handleGenerateSummary}
              disabled={isGeneratingSummary}
              className="px-4 py-2 rounded-lg bg-purple-500 text-white font-medium hover:bg-purple-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {isGeneratingSummary ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  <span>生成中...</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span>生成总结</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
