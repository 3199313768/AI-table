'use client';

import { useState, useEffect } from 'react';
import { Role } from '../types/meeting';
import RoleManagement from './RoleManagement';
import OnboardingGuide from './OnboardingGuide';
import { BUILT_IN_ROLES } from '../constants/roles';

const STORAGE_KEY = 'mirror-table-custom-roles';
const TOPIC_STORAGE_KEY = 'mirror-table-topic-library';

interface RolePreset {
  id: string;
  name: string;
  description: string;
  roleIds: string[];
  icon: string;
}

interface TopicPreset {
  id: string;
  title: string;
  background: string;
  created_at: string;
}

const ROLE_PRESETS: RolePreset[] = [
  { id: 'decision', name: '决策组合', description: '适合重要决策场景，包含现实主义者、逻辑审查者和创新者', roleIds: ['realist', 'logic-reviewer', 'innovator'], icon: '🎯' },
  { id: 'debate', name: '辩论组合', description: '观点激烈碰撞，包含极端立场者、和事佬和逻辑审查者', roleIds: ['extremist', 'mediator', 'logic-reviewer'], icon: '⚔️' },
  { id: 'creative', name: '创意组合', description: '激发创新思维，包含创新者、主持人和现实主义者', roleIds: ['innovator', 'host', 'realist'], icon: '💡' },
  { id: 'balanced', name: '平衡组合', description: '全面思考，包含所有核心角色', roleIds: ['host', 'logic-reviewer', 'realist', 'innovator'], icon: '⚖️' },
];

interface RoleSelectionProps {
  onStart: (issue: string, selectedRoleIds: string[], background: string) => void;
  onShowPersonalCenter?: () => void;
  onBackToHome?: () => void;
}

export default function RoleSelection({ onStart, onShowPersonalCenter, onBackToHome }: RoleSelectionProps) {
  const [issue, setIssue] = useState('');
  const [background, setBackground] = useState('');
  const [selectedRoleIds, setSelectedRoleIds] = useState<Set<string>>(new Set());
  const [customRoles, setCustomRoles] = useState<Role[]>([]);
  const [showRoleManagement, setShowRoleManagement] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const [topicPresets, setTopicPresets] = useState<TopicPreset[]>([]);
  const [showTopicLibrary, setShowTopicLibrary] = useState(false);

  // 从localStorage加载自定义角色
  useEffect(() => {
    const loadCustomRoles = () => {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        try {
          const roles = JSON.parse(stored) as Role[];
          setCustomRoles(roles);
        } catch (e) {
          console.error('Failed to load custom roles:', e);
        }
      }
    };

    loadCustomRoles();
    // 监听storage事件，以便在多个标签页之间同步
    window.addEventListener('storage', loadCustomRoles);
    return () => window.removeEventListener('storage', loadCustomRoles);
  }, []);

  // 检查是否需要显示新手引导
  useEffect(() => {
    const completed = localStorage.getItem('mirror-table-onboarding-completed');
    if (!completed) {
      setShowOnboarding(true);
    }
  }, []);

  // 当角色管理页面更新角色时，刷新列表
  const handleRoleUpdate = (roles: Role[]) => {
    setCustomRoles(roles);
    // 移除已删除角色的选中状态
    setSelectedRoleIds((prev) => {
      const next = new Set(prev);
      const roleIds = new Set(roles.map((r) => r.id));
      for (const id of prev) {
        if (!roleIds.has(id) && !BUILT_IN_ROLES.find((r) => r.id === id)) {
          next.delete(id);
        }
      }
      return next;
    });
  };

  const MIN_PARTICIPANTS = 2;
  const MAX_PARTICIPANTS = 6;

  const toggleRole = (roleId: string) => {
    setSelectedRoleIds((prev) => {
      const next = new Set(prev);
      if (next.has(roleId)) {
        // 取消选择
        next.delete(roleId);
      } else {
        // 选择角色，但不超过最大人数
        if (next.size < MAX_PARTICIPANTS) {
          next.add(roleId);
        } else {
          // 已达到最大人数，提示用户
          alert(`最多只能选择${MAX_PARTICIPANTS}个角色`);
        }
      }
      return next;
    });
  };

  const handleStart = () => {
    const selectedCount = selectedRoleIds.size;
    if (issue.trim() && selectedCount >= MIN_PARTICIPANTS && selectedCount <= MAX_PARTICIPANTS) {
      onStart(issue.trim(), Array.from(selectedRoleIds), background.trim());
    }
  };

  // 应用预设组合
  const handleApplyPreset = (preset: RolePreset) => {
    const presetRoleIds = new Set(preset.roleIds);
    // 检查预设中的角色是否都存在
    const allRoleIds = new Set([...BUILT_IN_ROLES.map((r) => r.id), ...customRoles.map((r) => r.id)]);
    const validRoleIds = preset.roleIds.filter((id) => allRoleIds.has(id));

    if (validRoleIds.length < MIN_PARTICIPANTS) {
      alert(`预设组合中的部分角色不存在，无法应用`);
      return;
    }

    setSelectedRoleIds(new Set(validRoleIds));
    setShowPresets(false);
  };

  const selectedCount = selectedRoleIds.size;
  const canStart =
    issue.trim().length > 0 &&
    selectedCount >= MIN_PARTICIPANTS &&
    selectedCount <= MAX_PARTICIPANTS;

  const isDisabled = selectedCount < MIN_PARTICIPANTS || selectedCount > MAX_PARTICIPANTS;

  // 获取提示信息
  const getHintMessage = () => {
    if (selectedCount < MIN_PARTICIPANTS) {
      return `至少选择${MIN_PARTICIPANTS}个角色`;
    }
    if (selectedCount > MAX_PARTICIPANTS) {
      return `最多只能选择${MAX_PARTICIPANTS}个角色`;
    }
    return '';
  };

  // 获取当前时间
  const getCurrentTime = () => {
    const now = new Date();
    return `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
  };

  const loadTopicPresets = () => {
    const stored = localStorage.getItem(TOPIC_STORAGE_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as TopicPreset[];
        setTopicPresets(parsed);
      } catch (e) {
        console.error('Failed to load topic presets:', e);
      }
    }
  };

  useEffect(() => {
    loadTopicPresets();
    window.addEventListener('storage', loadTopicPresets);
    return () => window.removeEventListener('storage', loadTopicPresets);
  }, []);

  const handleSaveTopic = () => {
    const trimmedTitle = issue.trim();
    if (!trimmedTitle) {
      alert('请先填写讨论问题');
      return;
    }
    const newTopic: TopicPreset = {
      id: `topic-${Date.now()}`,
      title: trimmedTitle,
      background: background.trim(),
      created_at: new Date().toISOString(),
    };
    const updated = [newTopic, ...topicPresets].slice(0, 20);
    localStorage.setItem(TOPIC_STORAGE_KEY, JSON.stringify(updated));
    setTopicPresets(updated);
  };

  const handleApplyTopic = (topic: TopicPreset) => {
    setIssue(topic.title);
    setBackground(topic.background);
  };

  const handleDeleteTopic = (topicId: string) => {
    const updated = topicPresets.filter((t) => t.id !== topicId);
    localStorage.setItem(TOPIC_STORAGE_KEY, JSON.stringify(updated));
    setTopicPresets(updated);
  };

  // 如果显示角色管理页面，则渲染管理组件
  if (showRoleManagement) {
    return (
      <RoleManagement
        onBack={() => setShowRoleManagement(false)}
        onRoleUpdate={handleRoleUpdate}
        onNavigateHome={() => setShowRoleManagement(false)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-gray-100 pb-20 w-full max-w-md md:max-w-xl lg:max-w-2xl mx-auto">
      {/* 新手引导 */}
      {showOnboarding && (
        <OnboardingGuide
          onComplete={() => setShowOnboarding(false)}
        />
      )}

      {/* 顶部导航栏 */}
      <div className="sticky top-0 z-50 bg-white border-b border-gray-200 px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between shadow-sm safe-area-pt">
        <div className="text-xs sm:text-sm font-medium text-gray-900">{getCurrentTime()}</div>
        <div className="text-sm sm:text-base font-semibold text-gray-900">AI思维圆桌</div>
        <div className="flex items-center gap-2 sm:gap-3">
          <button className="text-gray-600" aria-label="更多选项">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
            </svg>
          </button>
          <div className="w-8 h-8 rounded-full bg-gray-300"></div>
        </div>
      </div>

      {/* 主内容区 */}
      <div className="px-3 sm:px-4 pt-5 sm:pt-6 pb-20">
        {/* 应用标题 */}
        <div className="text-center mb-5 sm:mb-6 md:mb-8">
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 mb-2">AI思维圆桌</h1>
          <p className="text-xs sm:text-sm text-gray-600">让思想，在分歧中变得完整</p>
        </div>

        {/* 讨论问题输入区 */}
        <div className="mb-5 sm:mb-6">
          <div className="text-sm font-medium text-gray-700 mb-2">讨论问题</div>
          <input
            type="text"
            value={issue}
            onChange={(e) => setIssue(e.target.value)}
            placeholder="例如:低迷时期要不要逆势扩张?"
            className="w-full px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg border border-gray-300 bg-white text-sm sm:text-base text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        <div className="mb-5 sm:mb-6">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-medium text-gray-700">会议背景 (可选)</div>
            <button
              onClick={handleSaveTopic}
              className="text-xs text-blue-600 hover:text-blue-700"
            >
              保存到主题库
            </button>
          </div>
          <textarea
            value={background}
            onChange={(e) => setBackground(e.target.value)}
            placeholder="例如：当前公司处于降本增效阶段，团队规模20人…"
            rows={4}
            className="w-full px-3 sm:px-4 py-2.5 sm:py-3 rounded-lg border border-gray-300 bg-white text-sm sm:text-base text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
          />
        </div>
        <div className="mb-5 sm:mb-6">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-medium text-gray-700">主题库</div>
            <button
              onClick={() => setShowTopicLibrary(!showTopicLibrary)}
              className="text-xs text-blue-600 hover:text-blue-700"
              aria-expanded={showTopicLibrary}
            >
              {showTopicLibrary ? '收起' : '展开'}
            </button>
          </div>
          {showTopicLibrary && (
            <div className="space-y-2">
              {topicPresets.length === 0 ? (
                <div className="text-xs text-gray-500">暂无保存的主题</div>
              ) : (
                topicPresets.map((topic) => (
                  <div key={topic.id} className="bg-white rounded-lg border border-gray-200 p-3 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-gray-900">{topic.title}</div>
                        {topic.background.trim().length > 0 && (
                          <div className="mt-1 text-xs text-gray-600 line-clamp-2">{topic.background}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleApplyTopic(topic)}
                          className="text-xs text-blue-600 hover:text-blue-700"
                        >
                          应用
                        </button>
                        <button
                          onClick={() => handleDeleteTopic(topic.id)}
                          className="text-xs text-red-500 hover:text-red-600"
                        >
                          删除
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* 预设组合选择区 */}
        <div className="mb-5 sm:mb-6">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-medium text-gray-700">推荐组合</div>
            <button
              onClick={() => setShowPresets(!showPresets)}
              className="text-xs text-blue-600 hover:text-blue-700"
              aria-expanded={showPresets}
            >
              {showPresets ? '收起' : '展开'}
            </button>
          </div>
          {showPresets && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 mb-3">
              {ROLE_PRESETS.map((preset) => {
                const isValid = preset.roleIds.every(
                  (id) => BUILT_IN_ROLES.some((r) => r.id === id) || customRoles.some((r) => r.id === id)
                );
                const isSelected = preset.roleIds.every((id) => selectedRoleIds.has(id)) &&
                  preset.roleIds.length === selectedRoleIds.size &&
                  preset.roleIds.length > 0;

                return (
                  <button
                    key={preset.id}
                    onClick={() => handleApplyPreset(preset)}
                    disabled={!isValid}
                    className={`p-3 rounded-lg border-2 text-left transition-all ${isSelected
                        ? 'border-blue-500 bg-blue-50'
                        : isValid
                          ? 'border-gray-200 bg-white hover:border-gray-300'
                          : 'border-gray-200 bg-gray-50 opacity-50 cursor-not-allowed'
                      }`}
                  >
                    <div className="text-base sm:text-lg mb-1">{preset.icon}</div>
                    <div className="text-sm font-semibold text-gray-900 mb-1">{preset.name}</div>
                    <div className="text-xs text-gray-600 leading-relaxed">{preset.description}</div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 内置角色选择区 */}
        <div className="mb-5 sm:mb-6">
          <div className="text-sm font-medium text-gray-700 mb-3">内置角色 (可多选，最多{MAX_PARTICIPANTS}人)</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
            {BUILT_IN_ROLES.map((role) => {
              const isSelected = selectedRoleIds.has(role.id);
              const isMaxReached = selectedCount >= MAX_PARTICIPANTS && !isSelected;
              return (
                <div
                  key={role.id}
                  onClick={() => toggleRole(role.id)}
                  className={`relative p-3 sm:p-4 rounded-lg border-2 transition-all ${isSelected
                      ? 'border-yellow-400 bg-yellow-50 cursor-pointer'
                      : isMaxReached
                        ? 'border-gray-200 bg-gray-50 cursor-not-allowed opacity-50'
                        : 'border-gray-200 bg-white hover:border-gray-300 cursor-pointer'
                    }`}
                >
                  {isSelected && (
                    <div className="absolute top-2 right-2">
                      <svg className="w-5 h-5 text-yellow-500" fill="currentColor" viewBox="0 0 20 20">
                        <path
                          fillRule="evenodd"
                          d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </div>
                  )}
                  <div className="pr-6">
                    <div className="text-sm sm:text-base font-semibold text-gray-900 mb-1">{role.name}</div>
                    <div className="text-xs text-gray-600 leading-relaxed">{role.description}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 自定义角色区 */}
        <div className="mb-5 sm:mb-6">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-medium text-gray-700">自定义角色</div>
            <button
              onClick={() => setShowRoleManagement(true)}
              className="text-sm text-blue-600 hover:text-blue-700"
            >
              管理/新增
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
            {customRoles.map((role) => {
              const isSelected = selectedRoleIds.has(role.id);
              const isMaxReached = selectedCount >= MAX_PARTICIPANTS && !isSelected;
              return (
                <div
                  key={role.id}
                  onClick={() => toggleRole(role.id)}
                  className={`relative p-3 sm:p-4 rounded-lg border-2 transition-all ${isSelected
                      ? 'border-yellow-400 bg-yellow-50 cursor-pointer'
                      : isMaxReached
                        ? 'border-gray-200 bg-gray-50 cursor-not-allowed opacity-50'
                        : 'border-gray-200 bg-white hover:border-gray-300 cursor-pointer'
                    }`}
                >
                  {isSelected && (
                    <div className="absolute top-2 right-2">
                      <svg className="w-5 h-5 text-yellow-500" fill="currentColor" viewBox="0 0 20 20">
                        <path
                          fillRule="evenodd"
                          d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </div>
                  )}
                  <div className="pr-6">
                    <div className="text-sm sm:text-base font-semibold text-gray-900">{role.name}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 开始圆桌按钮 */}
        <div className="mb-5 sm:mb-6">
          {/* 提示信息 */}
          {issue.trim() && isDisabled && (
            <div className="mb-3 text-sm text-orange-600 bg-orange-50 border border-orange-200 rounded-lg px-3 py-2">
              {getHintMessage()}
            </div>
          )}

          {/* 已选择角色数量提示 */}
          {selectedCount > 0 && (
            <div className="mb-3 text-sm text-gray-600 text-center">
              已选择 {selectedCount} / {MAX_PARTICIPANTS} 个角色
            </div>
          )}

          <button
            onClick={handleStart}
            disabled={!canStart}
            className={`w-full py-3 sm:py-4 rounded-xl font-semibold text-base sm:text-lg shadow-lg transition-all active:scale-[0.98] ${canStart
                ? 'bg-linear-to-r from-yellow-400 via-orange-400 to-yellow-500 text-white hover:shadow-xl cursor-pointer'
                : 'bg-gray-300 text-gray-500 cursor-not-allowed opacity-60'
              }`}
          >
            开始圆桌
          </button>
        </div>
      </div>

      {/* 底部导航栏 */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-around w-full max-w-md md:max-w-xl lg:max-w-2xl mx-auto shadow-lg safe-area-pb">
        <button onClick={() => onBackToHome?.()} className="flex flex-col items-center gap-1 min-h-[48px] min-w-[48px] justify-center touch-target-min" title="主页">
          <svg className="w-6 h-6 text-gray-900" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
          <span className="text-xs sm:text-sm font-medium text-gray-900">主页</span>
        </button>
        <button onClick={() => onShowPersonalCenter?.()} className="flex flex-col items-center gap-1 min-h-[48px] min-w-[48px] justify-center touch-target-min" title="个人中心">
          <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
          <span className="text-xs sm:text-sm font-medium text-gray-400">个人中心</span>
        </button>
      </div>
    </div>
  );
}
