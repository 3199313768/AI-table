'use client';

import { useEffect, useMemo, useState } from 'react';
import { MeetingData, Participant, ParticipantPosition } from '../types/meeting';
import Avatar from './Avatar';
import SpeechBubble from './SpeechBubble';

const DEFAULT_PARTICIPANTS: Participant[] = [
  { id: 'momo', name: 'Momo', emoji: '👤', color: 'pink', position: 'top-left' },
  { id: 'neo', name: 'Neo', emoji: '🤖', color: 'green', position: 'bottom-left' },
  { id: 'oldk', name: 'Old K', emoji: '👔', color: 'slate', position: 'top-right' },
  { id: 'lin', name: 'Lin', emoji: '🧠', color: 'yellow', position: 'bottom-right' },
];

function getNextSpeakerId(dialogueLength: number, participants: Participant[]) {
  if (participants.length === 0) return '';
  const participantIds = participants.map((p) => p.id);
  return participantIds[dialogueLength % participantIds.length];
}

interface MeetingRoomProps {
  initialIssue?: string;
  initialParticipants?: Participant[];
  onBack?: () => void;
}

function buildMarkdown(meetingData: MeetingData) {
  const lines: string[] = [];
  lines.push(`# ${meetingData.meeting_title}`);
  lines.push('');
  lines.push('## 参与者');
  for (const p of meetingData.participants) {
    lines.push(`- ${p.name} (${p.id})`);
  }
  lines.push('');
  lines.push('## 对话记录');
  for (const item of meetingData.dialogue) {
    const speaker = meetingData.participants.find((p) => p.id === item.speaker_id);
    const speakerName = speaker?.name ?? item.speaker_id;
    const mood = item.mood ? `【${item.mood}】` : '';
    lines.push(`- **${speakerName}**${mood}: ${item.content}`);
  }
  if (meetingData.conclusion) {
    lines.push('');
    lines.push('## 结论');
    lines.push(`- verdict: ${meetingData.conclusion.verdict}`);
    lines.push(`- risk_score: ${meetingData.conclusion.risk_score}`);
  }
  lines.push('');
  return lines.join('\n');
}

function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function MeetingRoom({ initialIssue = '', initialParticipants, onBack }: MeetingRoomProps) {
  const [issue, setIssue] = useState(initialIssue);
  const [meetingData, setMeetingData] = useState<MeetingData>({
    meeting_title: initialIssue || '请输入议题并开始会议',
    participants: initialParticipants || DEFAULT_PARTICIPANTS,
    dialogue: [],
  });
  const [currentStep, setCurrentStep] = useState(0);
  const [isAutoPlay, setIsAutoPlay] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 当初始参数变化时更新状态
  useEffect(() => {
    if (initialIssue) {
      setIssue(initialIssue);
      setMeetingData((prev) => ({
        ...prev,
        meeting_title: initialIssue,
      }));
    }
    if (initialParticipants && initialParticipants.length > 0) {
      setMeetingData((prev) => ({
        ...prev,
        participants: initialParticipants,
      }));
    }
  }, [initialIssue, initialParticipants]);

  const currentDialogue = useMemo(() => {
    if (currentStep < 0 || currentStep >= meetingData.dialogue.length) {
      return null;
    }
    return meetingData.dialogue[currentStep];
  }, [currentStep, meetingData.dialogue]);

  const currentSpeaker = useMemo(() => {
    if (!currentDialogue) return null;
    return meetingData.participants.find(
      (p) => p.id === currentDialogue.speaker_id
    );
  }, [currentDialogue, meetingData.participants]);

  const canPrevious = currentStep > 0;
  const canNextLocal = currentStep < meetingData.dialogue.length - 1;
  const canRequestNext = !isRequesting && issue.trim().length > 0;

  // 自动播放逻辑
  useEffect(() => {
    if (isAutoPlay && currentStep < meetingData.dialogue.length - 1) {
      const timer = setTimeout(() => {
        setCurrentStep((prev) => prev + 1);
      }, 3000); // 3秒间隔

      return () => clearTimeout(timer);
    } else if (isAutoPlay && currentStep >= meetingData.dialogue.length - 1) {
      // 播放完毕，自动停止
      setIsAutoPlay(false);
    }
  }, [isAutoPlay, currentStep, meetingData.dialogue.length]);

  const handleStart = () => {
    const cleaned = issue.trim();
    if (!cleaned) return;
    setError(null);
    setIsAutoPlay(false);
    setMeetingData({
      meeting_title: cleaned,
      participants: DEFAULT_PARTICIPANTS,
      dialogue: [],
    });
    setCurrentStep(0);
  };

  const handleNext = async () => {
    setError(null);
    // 若本地已有下一条，直接切换
    if (canNextLocal) {
      setCurrentStep((prev) => prev + 1);
      return;
    }

    if (!canRequestNext) return;

    try {
      setIsRequesting(true);
      const nextSpeakerId = getNextSpeakerId(meetingData.dialogue.length, meetingData.participants);
      const res = await fetch('/api/meeting/next', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meeting_title: meetingData.meeting_title,
          participants: meetingData.participants,
          dialogue: meetingData.dialogue,
          next_speaker_id: nextSpeakerId,
        }),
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

      if (!data?.speaker_id || typeof data.content !== 'string') {
        throw new Error('后端返回格式不正确');
      }

      setMeetingData((prev) => ({
        ...prev,
        dialogue: [
          ...prev.dialogue,
          { speaker_id: data.speaker_id, content: data.content, mood: data.mood },
        ],
      }));
      setCurrentStep((prev) => prev + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : '未知错误');
      setIsAutoPlay(false);
    } finally {
      setIsRequesting(false);
    }
  };

  const handlePrevious = () => {
    if (canPrevious) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const toggleAutoPlay = () => {
    if (meetingData.dialogue.length === 0) return;
    setIsAutoPlay((prev) => !prev);
  };

  const handleReset = () => {
    setCurrentStep(0);
    setIsAutoPlay(false);
  };

  const handleDownloadJson = () => {
    const filename = `meeting-${Date.now()}.json`;
    downloadText(filename, JSON.stringify(meetingData, null, 2), 'application/json;charset=utf-8');
  };

  const handleDownloadMarkdown = () => {
    const filename = `meeting-${Date.now()}.md`;
    downloadText(filename, buildMarkdown(meetingData), 'text/markdown;charset=utf-8');
  };

  return (
    <div
      className="relative w-full h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-black overflow-hidden floor-texture"
      style={{ perspective: '1200px', perspectiveOrigin: '50% 50%' }}
    >
      {/* 顶部输入区 */}
      <div className="absolute top-6 left-1/2 transform -translate-x-1/2 z-40 w-[min(900px,92vw)]">
        <div className="bg-black/40 backdrop-blur-md border border-white/10 rounded-xl p-4">
          <div className="flex flex-col gap-3">
            {onBack && (
              <div className="flex justify-end">
                <button
                  onClick={onBack}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white/90 border border-white/15 transition-colors text-sm"
                >
                  返回角色选择
                </button>
              </div>
            )}
            <div className="flex flex-col gap-2">
              <div className="text-sm text-white/80">议题</div>
              <div className="flex gap-2">
                <input
                  value={issue}
                  onChange={(e) => setIssue(e.target.value)}
                  placeholder="例如：是否应该辞职去创业？"
                  className="flex-1 px-3 py-2 rounded-lg bg-white/10 border border-white/15 text-white placeholder:text-white/40 outline-none focus:border-white/30"
                />
                <button
                  onClick={handleStart}
                  disabled={issue.trim().length === 0}
                  className="px-4 py-2 rounded-lg bg-emerald-500/80 hover:bg-emerald-500 text-white border border-emerald-400/30 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  开始会议
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              <button
                onClick={handleDownloadJson}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white/90 border border-white/15 transition-colors text-sm"
              >
                下载 JSON
              </button>
              <button
                onClick={handleDownloadMarkdown}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white/90 border border-white/15 transition-colors text-sm"
              >
                下载 Markdown
              </button>
              <div className="text-xs text-white/50">
                {isRequesting ? '正在生成下一位发言…' : '点击「下一条」将向后端请求下一位发言'}
              </div>
            </div>

            {error && (
              <div className="text-sm text-red-300 bg-red-950/30 border border-red-400/20 rounded-lg px-3 py-2">
                {error}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 场景容器 - 45度角视角 */}
      <div
        className="absolute inset-0"
        style={{
          transform: 'rotateX(45deg)',
          transformStyle: 'preserve-3d',
          transformOrigin: '50% 50%',
        }}
      >
        {/* 地面聚光灯效果 - 在角色位置附近，45度视角调整 */}
        {meetingData.participants.map((participant) => {
          const spotlightColors: Record<string, string> = {
            pink: 'rgba(236, 72, 153, 0.15)',
            green: 'rgba(34, 197, 94, 0.15)',
            slate: 'rgba(100, 116, 139, 0.15)',
            yellow: 'rgba(234, 179, 8, 0.15)',
          };
          const spotlightColor = spotlightColors[participant.color] || 'rgba(255, 255, 255, 0.1)';

          // 45度视角下的圆形分布位置（围绕圆桌）
          const spotlightPositions: Record<ParticipantPosition, { top: string; left: string }> = {
            'top-left': { top: '35%', left: '30%' },      // 左上，约10点钟方向
            'bottom-left': { top: '65%', left: '30%' },   // 左下，约8点钟方向
            'top-right': { top: '35%', left: '70%' },      // 右上，约2点钟方向
            'bottom-right': { top: '65%', left: '70%' },   // 右下，约4点钟方向
          };
          const pos = spotlightPositions[participant.position];

          return (
            <div
              key={`spotlight-${participant.id}`}
              className="absolute rounded-full"
              style={{
                top: pos.top,
                left: pos.left,
                width: '200px',
                height: '200px',
                background: `radial-gradient(circle, ${spotlightColor} 0%, transparent 70%)`,
                filter: 'blur(40px)',
                transform: 'translate(-50%, -50%) scaleY(0.6)',
                zIndex: 1,
              }}
            />
          );
        })}

        {/* 地面投影 - 桌子下方的模糊椭圆，45度视角下更扁平 */}
        <div
          className="absolute top-[calc(50%+140px)] left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-0"
          style={{
            width: '400px',
            height: '120px',
            background: 'radial-gradient(ellipse, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.3) 40%, transparent 70%)',
            filter: 'blur(25px)',
            transform: 'scaleY(0.5)',
          }}
        ></div>

        {/* 中央圆桌 - 45度视角下呈现椭圆形 */}
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-10">
          <div
            className="w-80 h-64 rounded-full border-4 border-amber-900 flex items-center justify-center wood-texture relative"
            style={{
              boxShadow: '0 20px 60px rgba(0,0,0,0.8), 0 10px 30px rgba(0,0,0,0.6), 0 5px 15px rgba(0,0,0,0.4)',
              background: `
                radial-gradient(ellipse at 50% 50%, 
                  rgba(251, 191, 36, 0.3) 0%,
                  rgba(217, 119, 6, 0.25) 25%,
                  rgba(180, 83, 9, 0.2) 50%,
                  rgba(146, 64, 14, 0.15) 75%,
                  rgba(120, 53, 15, 0.1) 100%
                ),
                radial-gradient(ellipse at 50% 50%, 
                  rgba(245, 158, 11, 0.2) 0%,
                  rgba(217, 119, 6, 0.15) 40%,
                  transparent 70%
                ),
                linear-gradient(to bottom right, 
                  rgba(217, 119, 6, 0.95),
                  rgba(180, 83, 9, 0.98),
                  rgba(146, 64, 14, 1)
                )
              `,
              transform: 'scaleY(0.6)',
            }}
          >
            <div className="w-60 h-48 rounded-full bg-gradient-to-br from-amber-800 via-amber-700 to-amber-800 border-2 border-amber-900/50 relative">
              {/* 模拟黄色木质年轮效果 */}
              <div className="absolute inset-0 rounded-full border border-amber-900/40" style={{ width: '60%', height: '60%', top: '20%', left: '20%' }}></div>
              <div className="absolute inset-0 rounded-full border border-amber-900/30" style={{ width: '40%', height: '40%', top: '30%', left: '30%' }}></div>
            </div>
          </div>
        </div>

        {/* 4个角色头像 */}
        {meetingData.participants.map((participant, index) => {
          const isActive = currentSpeaker?.id === participant.id;
          return (
            <Avatar
              key={participant.id}
              participant={participant}
              isActive={isActive}
              position={participant.position}
              index={index}
            />
          );
        })}

        {/* 对话气泡 */}
        {currentDialogue && currentSpeaker && (
          <SpeechBubble
            content={currentDialogue.content}
            position={currentSpeaker.position}
            mood={currentDialogue.mood}
          />
        )}
      </div>

      {/* 控制按钮区域 */}
      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 flex flex-col items-center gap-4">
        {/* 进度显示 */}
        <div className="text-sm text-white/70">
          {meetingData.dialogue.length === 0 ? '0 / 0' : `${currentStep + 1} / ${meetingData.dialogue.length}`}
        </div>

        {/* 按钮组 */}
        <div className="flex items-center gap-3">
          <button
            onClick={handlePrevious}
            disabled={!canPrevious}
            className="px-4 py-2 bg-white/10 backdrop-blur-sm text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-white/20 transition-colors border border-white/20"
          >
            上一条
          </button>

          <button
            onClick={toggleAutoPlay}
            disabled={meetingData.dialogue.length === 0}
            className={`px-6 py-2 rounded-lg transition-colors border ${isAutoPlay
              ? 'bg-red-500/80 hover:bg-red-500 text-white border-red-400/30'
              : 'bg-blue-500/80 hover:bg-blue-500 text-white border-blue-400/30'
              } backdrop-blur-sm`}
          >
            {isAutoPlay ? '暂停' : '自动播放'}
          </button>

          <button
            onClick={handleNext}
            disabled={isRequesting || issue.trim().length === 0}
            className="px-4 py-2 bg-white/10 backdrop-blur-sm text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-white/20 transition-colors border border-white/20"
          >
            下一条{isRequesting ? '…' : ''}
          </button>

          <button
            onClick={handleReset}
            className="px-4 py-2 bg-white/10 backdrop-blur-sm text-white rounded-lg hover:bg-white/20 transition-colors border border-white/20"
          >
            重置
          </button>
        </div>
      </div>

      {/* 会议标题 */}
      <div className="absolute top-8 left-1/2 transform -translate-x-1/2">
        <h1 className="text-2xl font-bold text-white text-center drop-shadow-lg">
          {meetingData.meeting_title}
        </h1>
      </div>

      {/* 底部对话记录（倒序：最新在上） */}
      <div className="absolute bottom-28 left-6 right-6 z-40 pointer-events-none">
        <div className="max-w-4xl mx-auto">
          <div className="bg-black/35 backdrop-blur-md border border-white/10 rounded-xl p-3">
            <div className="text-xs text-white/60 mb-2">对话记录（最新在上）</div>
            <div className="max-h-44 overflow-auto pr-1 pointer-events-auto">
              {meetingData.dialogue.length === 0 ? (
                <div className="text-sm text-white/40">暂无记录</div>
              ) : (
                <div className="flex flex-col gap-2">
                  {[...meetingData.dialogue].reverse().map((item, idx) => {
                    const speaker = meetingData.participants.find((p) => p.id === item.speaker_id);
                    const speakerName = speaker?.name ?? item.speaker_id;
                    const mood = item.mood ? `（${item.mood}）` : '';
                    return (
                      <div
                        key={`${item.speaker_id}-${meetingData.dialogue.length - idx}`}
                        className="text-sm text-white/85"
                      >
                        <span className="text-white/70">{speakerName}{mood}：</span>
                        <span className="whitespace-pre-wrap">{item.content}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
