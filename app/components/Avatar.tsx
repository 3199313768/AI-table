import { Participant, ParticipantPosition } from '../types/meeting';

interface AvatarProps {
  participant: Participant;
  isActive: boolean;
  position: ParticipantPosition;
  index: number;
}

// 45度视角下的圆形分布位置（围绕圆桌）
const positionClasses: Record<ParticipantPosition, string> = {
  'top-left': 'top-[35%] left-[30%]',      // 左上，约10点钟方向
  'bottom-left': 'top-[65%] left-[30%]',   // 左下，约8点钟方向
  'top-right': 'top-[35%] right-[30%]',    // 右上，约2点钟方向
  'bottom-right': 'top-[65%] right-[30%]',  // 右下，约4点钟方向
};

const colorRingClasses: Record<string, string> = {
  pink: 'ring-pink-500',
  green: 'ring-green-500',
  slate: 'ring-slate-500',
  yellow: 'ring-yellow-500',
};

const colorBgClasses: Record<string, string> = {
  pink: 'bg-pink-500',
  green: 'bg-green-500',
  slate: 'bg-slate-500',
  yellow: 'bg-yellow-500',
};

const breatheAnimationClasses: Record<string, string> = {
  pink: 'animate-breathe-pink',
  green: 'animate-breathe-green',
  slate: 'animate-breathe-slate',
  yellow: 'animate-breathe-yellow',
};

const floatAnimations = ['animate-float-idle-1', 'animate-float-idle-2', 'animate-float-idle-3', 'animate-float-idle-4'];

const rippleAnimationClasses: Record<string, string> = {
  pink: 'animate-ripple-pink',
  green: 'animate-ripple-green',
  slate: 'animate-ripple-slate',
  yellow: 'animate-ripple-yellow',
};

export default function Avatar({ participant, isActive, position, index }: AvatarProps) {
  const ringColor = colorRingClasses[participant.color] || 'ring-gray-500';
  const bgColor = colorBgClasses[participant.color] || 'bg-gray-500';
  const breatheAnimation = breatheAnimationClasses[participant.color] || '';
  const rippleAnimation = rippleAnimationClasses[participant.color] || '';
  const floatAnimation = floatAnimations[index % 4];
  const initial = participant.name.charAt(0).toUpperCase();
  const scale = isActive ? 1.1 : 1;

  return (
    <div
      className={`absolute ${positionClasses[position]} z-20 ${isActive
          ? `opacity-100 ${ringColor} ring-4 ring-offset-2 ring-offset-transparent`
          : 'opacity-70'
        }`}
      style={{
        transform: `translate(-50%, -50%) scale(${scale})`,
        transformStyle: 'preserve-3d',
        transition: 'opacity 0.3s ease-in-out, transform 0.3s ease-in-out',
      }}
    >
      <div
        className={`flex flex-col items-center gap-0 ${isActive ? 'animate-bounce-talking' : floatAnimation}`}
        style={{
          willChange: 'transform',
          transformStyle: 'preserve-3d',
        }}
      >
        {/* 椅子 */}
        <div
          className={`relative w-24 h-16 mb-1 ${isActive ? 'animate-chair-highlight' : ''}`}
          style={{
            transformStyle: 'preserve-3d',
          }}
        >
          {/* 椅子座面 */}
          <div
            className="absolute bottom-0 w-full h-6 bg-gradient-to-b from-amber-700 to-amber-800 rounded-t-lg border-2 border-amber-900/50 chair-wood-texture"
            style={{
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.6), inset 0 1px 2px rgba(255, 255, 255, 0.1)',
            }}
          />
          {/* 椅子靠背 */}
          <div
            className="absolute bottom-6 left-1/2 transform -translate-x-1/2 w-20 h-12 bg-gradient-to-b from-amber-700 to-amber-800 rounded-t-lg border-2 border-amber-900/50 chair-wood-texture"
            style={{
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.6), inset 0 1px 2px rgba(255, 255, 255, 0.1)',
              transform: 'perspective(100px) rotateX(10deg)',
            }}
          />
          {/* 椅子腿 */}
          <div className="absolute bottom-0 left-2 w-1 h-4 bg-amber-900/90 chair-wood-texture" style={{ boxShadow: '0 2px 4px rgba(0, 0, 0, 0.5)' }} />
          <div className="absolute bottom-0 right-2 w-1 h-4 bg-amber-900/90 chair-wood-texture" style={{ boxShadow: '0 2px 4px rgba(0, 0, 0, 0.5)' }} />
        </div>

        {/* 身体 */}
        <div
          className={`relative w-16 h-20 mb-1 ${isActive ? 'animate-body-highlight' : ''}`}
          style={{
            transformStyle: 'preserve-3d',
          }}
        >
          {/* 身体轮廓 */}
          <div
            className="absolute bottom-0 left-1/2 transform -translate-x-1/2 w-12 h-16 bg-gradient-to-b from-gray-800 to-gray-900 rounded-t-full border border-gray-700/50"
            style={{
              boxShadow: '0 2px 6px rgba(0, 0, 0, 0.5), inset 0 1px 2px rgba(255, 255, 255, 0.05)',
            }}
          />
        </div>

        {/* 头部 */}
        <div
          className={`w-20 h-20 flex items-center justify-center text-3xl font-bold text-white rounded-full ${bgColor} border-2 border-white/20 relative ${isActive ? `${breatheAnimation} ${rippleAnimation}` : ''
            }`}
          style={{
            borderBottom: '3px solid rgba(0, 0, 0, 0.4)',
            boxShadow: isActive
              ? undefined
              : 'inset 0 2px 4px rgba(0, 0, 0, 0.3), 0 4px 6px rgba(0, 0, 0, 0.2)',
            willChange: isActive ? 'transform, box-shadow' : 'transform',
            transformStyle: 'preserve-3d',
          }}
        >
          {initial}
        </div>

        {/* 名字标签 */}
        <span className="text-xs font-medium text-white/90 mt-1 drop-shadow-lg">
          {participant.name}
        </span>
      </div>
    </div>
  );
}
