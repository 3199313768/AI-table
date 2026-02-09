'use client';

import { useState, useEffect } from 'react';
import { ParticipantPosition } from '../types/meeting';

interface SpeechBubbleProps {
  content: string;
  position: ParticipantPosition;
  mood?: string;
}

// 45度视角下的气泡位置 - 左侧角色气泡向右弹出，右侧角色气泡向左弹出
const bubblePositionClasses: Record<ParticipantPosition, string> = {
  'top-left': 'left-[calc(30%+140px)] top-[35%]',
  'bottom-left': 'left-[calc(30%+140px)] top-[65%]',
  'top-right': 'right-[calc(30%+140px)] top-[35%]',
  'bottom-right': 'right-[calc(30%+140px)] top-[65%]',
};

// 气泡尾巴方向 - 左侧角色尾巴在左，右侧角色尾巴在右
const tailClasses: Record<ParticipantPosition, string> = {
  'top-left': 'before:left-[-12px] before:border-r-white/10',
  'bottom-left': 'before:left-[-12px] before:border-r-white/10',
  'top-right': 'before:right-[-12px] before:border-l-white/10',
  'bottom-right': 'before:right-[-12px] before:border-l-white/10',
};

// 气泡生长动画的transform-origin
const transformOrigins: Record<ParticipantPosition, string> = {
  'top-left': 'left center',
  'bottom-left': 'left center',
  'top-right': 'right center',
  'bottom-right': 'right center',
};

export default function SpeechBubble({ content, position, mood }: SpeechBubbleProps) {
  const [displayedText, setDisplayedText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isGrowing, setIsGrowing] = useState(true);

  useEffect(() => {
    setDisplayedText('');
    setIsTyping(true);
    setIsGrowing(true);
    let index = 0;

    const timer = setInterval(() => {
      if (index < content.length) {
        setDisplayedText(content.slice(0, index + 1));
        index++;
      } else {
        setIsTyping(false);
        clearInterval(timer);
      }
    }, 80); // 80ms per character

    // 生长动画完成后
    const growTimer = setTimeout(() => {
      setIsGrowing(false);
    }, 300);

    return () => {
      clearInterval(timer);
      clearTimeout(growTimer);
    };
  }, [content]);

  return (
    <div
      className={`absolute ${bubblePositionClasses[position]} max-w-xs z-30 ${isGrowing ? 'animate-bubble-grow' : ''}`}
      style={{
        transform: 'rotateX(-45deg) translateY(-50%)',
        transformOrigin: transformOrigins[position],
        transformStyle: 'preserve-3d',
      }}
    >
      <div
        className={`relative bg-white/10 backdrop-blur-md text-white rounded-lg px-4 py-3 shadow-xl border border-white/20 ${tailClasses[position]} before:content-[''] before:absolute before:top-1/2 before:w-0 before:h-0 before:border-t-[12px] before:border-t-transparent before:border-b-[12px] before:border-b-transparent`}
      >
        {mood && (
          <div className="text-xs text-white/60 mb-1">
            情绪：{mood}
          </div>
        )}
        <p className="text-sm leading-relaxed whitespace-pre-wrap">
          {displayedText}
          {isTyping && <span className="inline-block w-0.5 h-4 bg-white/80 ml-1 animate-pulse">|</span>}
        </p>
      </div>
    </div>
  );
}
