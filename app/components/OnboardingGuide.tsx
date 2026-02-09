'use client';

import { useState, useEffect } from 'react';

const STORAGE_KEY = 'mirror-table-onboarding-completed';

interface OnboardingGuideProps {
  onComplete: () => void;
}

interface GuideStep {
  title: string;
  content: string;
  position: 'top' | 'bottom' | 'left' | 'right' | 'center';
}

const GUIDE_STEPS: GuideStep[] = [
  {
    title: '欢迎使用 AI思维圆桌',
    content: '这是一个多角色思维博弈系统，通过不同角色的观点碰撞，帮助你更全面地思考问题。',
    position: 'center',
  },
  {
    title: '第一步：输入讨论问题',
    content: '在输入框中输入你想要讨论的问题，例如："是否应该辞职去创业？"',
    position: 'bottom',
  },
  {
    title: '第二步：选择参与角色',
    content: '选择2-6个角色参与讨论。每个角色都有不同的思维方式和立场，建议选择观点差异较大的角色。',
    position: 'bottom',
  },
  {
    title: '第三步：开始讨论',
    content: '点击"开始圆桌"后，角色会轮流发言。点击"下一位"按钮控制讨论节奏。',
    position: 'bottom',
  },
  {
    title: '第四步：查看和导出',
    content: '讨论过程中可以查看历史记录，结束后可以导出为JSON或Markdown格式保存。',
    position: 'bottom',
  },
];

export default function OnboardingGuide({ onComplete }: OnboardingGuideProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // 检查是否已完成引导
    const completed = localStorage.getItem(STORAGE_KEY);
    if (!completed) {
      setIsVisible(true);
    }
  }, []);

  const handleNext = () => {
    if (currentStep < GUIDE_STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleComplete();
    }
  };

  const handleSkip = () => {
    handleComplete();
  };

  const handleComplete = () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    setIsVisible(false);
    onComplete();
  };

  if (!isVisible) {
    return null;
  }

  const step = GUIDE_STEPS[currentStep];
  const isFirst = currentStep === 0;
  const isLast = currentStep === GUIDE_STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-3 sm:p-4 safe-area-pt safe-area-pb">
      <div
        className={`bg-white rounded-lg shadow-xl p-4 sm:p-6 w-full max-w-sm md:max-w-md mx-auto ${step.position === 'center' ? 'relative' : ''
          }`}
      >
        {/* 进度指示器 */}
        <div className="flex items-center justify-between mb-4">
          <div className="text-xs sm:text-sm text-gray-500">
            步骤 {currentStep + 1} / {GUIDE_STEPS.length}
          </div>
          <button
            onClick={handleSkip}
            className="text-gray-400 hover:text-gray-600"
            title="跳过引导"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 进度条 */}
        <div className="mb-4">
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-300"
              style={{ width: `${((currentStep + 1) / GUIDE_STEPS.length) * 100}%` }}
            ></div>
          </div>
        </div>

        {/* 内容 */}
        <div className="mb-6">
          <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2">{step.title}</h3>
          <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">{step.content}</p>
        </div>

        {/* 操作按钮 */}
        <div className="flex gap-3">
          {!isFirst && (
            <button
              onClick={() => setCurrentStep(currentStep - 1)}
              className="flex-1 px-4 py-2.5 sm:py-3 min-h-[44px] text-xs sm:text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors touch-target-min"
            >
              上一步
            </button>
          )}
          <button
            onClick={handleNext}
            className={`flex-1 px-4 py-2.5 sm:py-3 min-h-[44px] text-xs sm:text-sm font-medium text-white rounded-lg transition-colors touch-target-min ${isLast
              ? 'bg-green-500 hover:bg-green-600'
              : 'bg-blue-500 hover:bg-blue-600'
              }`}
          >
            {isLast ? '开始使用' : '下一步'}
          </button>
        </div>
      </div>
    </div>
  );
}
