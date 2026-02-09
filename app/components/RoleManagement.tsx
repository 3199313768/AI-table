'use client';

import { useState, useEffect } from 'react';
import { Role } from '../types/meeting';

const STORAGE_KEY = 'mirror-table-custom-roles';
const ROLE_TEMPLATES: Array<Pick<Role, 'name' | 'description' | 'tags' | 'emotionIntensity' | 'maxResponseLength' | 'knowledgeBase' | 'model'>> = [
  {
    name: '现实主义者',
    description: '关注现实约束与可执行性，擅长指出资源、时间与成本边界。',
    tags: ['现实', '执行', '风险'],
    emotionIntensity: 3,
    maxResponseLength: 180,
  },
  {
    name: '逻辑审查者',
    description: '专注推理链条的完整性，识别隐含前提与逻辑漏洞。',
    tags: ['逻辑', '审查', '批判'],
    emotionIntensity: 2,
    maxResponseLength: 180,
  },
  {
    name: '创新者',
    description: '提出非传统方案与新颖视角，强调突破与可能性。',
    tags: ['创新', '想象力', '突破'],
    emotionIntensity: 4,
    maxResponseLength: 200,
  },
];

interface RoleManagementProps {
  onBack: () => void;
  onRoleUpdate?: (roles: Role[]) => void;
  onNavigateHome?: () => void;
}

export default function RoleManagement({ onBack, onRoleUpdate, onNavigateHome }: RoleManagementProps) {
  const [customRoles, setCustomRoles] = useState<Role[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [roleTags, setRoleTags] = useState<string[]>([]); // 新增状态
  const [roleEmotionIntensity, setRoleEmotionIntensity] = useState(3);
  const [roleMaxResponseLength, setRoleMaxResponseLength] = useState(180);
  const [roleKnowledgeBase, setRoleKnowledgeBase] = useState('');
  const [roleModel, setRoleModel] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingComplete, setIsGeneratingComplete] = useState(false);

  // 从localStorage加载自定义角色
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const roles = JSON.parse(stored) as Role[];
        setCustomRoles(roles);
        if (onRoleUpdate) {
          onRoleUpdate(roles);
        }
      } catch (e) {
        console.error('Failed to load custom roles:', e);
      }
    }
  }, [onRoleUpdate]);

  // 保存到localStorage
  const saveRoles = (roles: Role[]) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(roles));
    setCustomRoles(roles);
    if (onRoleUpdate) {
      onRoleUpdate(roles);
    }
  };

  const allTags = Array.from(
    new Set(customRoles.flatMap((role) => role.tags ?? []).filter((tag) => tag.trim().length > 0))
  );
  const visibleRoles = selectedTag
    ? customRoles.filter((role) => (role.tags ?? []).includes(selectedTag))
    : customRoles;

  // AI生成角色描述
  const handleGenerateDescription = async () => {
    if (!roleName.trim()) {
      return;
    }

    setIsGenerating(true);
    setIsGeneratingComplete(false);
    setRoleDescription('');

    try {
      const res = await fetch('/api/role/generate-description', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roleName: roleName.trim() }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({ error: '请求失败' }));
        throw new Error(error.error || `请求失败：${res.status}`);
      }

      const data = await res.json();
      if (data.description) {
        setRoleDescription(data.description);
        setIsGeneratingComplete(true);
      } else {
        throw new Error('生成失败：返回内容为空');
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : '生成失败，请稍后重试');
      setIsGeneratingComplete(false);
    } finally {
      setIsGenerating(false);
    }
  };

  // AI完善描述
  const handleImproveDescription = async () => {
    if (!roleName.trim() || !roleDescription.trim()) {
      return;
    }

    setIsGenerating(true);
    setIsGeneratingComplete(false);

    try {
      const res = await fetch('/api/role/generate-description', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roleName: roleName.trim() }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({ error: '请求失败' }));
        throw new Error(error.error || `请求失败：${res.status}`);
      }

      const data = await res.json();
      if (data.description) {
        setRoleDescription(data.description);
        setIsGeneratingComplete(true);
      } else {
        throw new Error('完善失败：返回内容为空');
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : '完善失败，请稍后重试');
      setIsGeneratingComplete(false);
    } finally {
      setIsGenerating(false);
    }
  };

  // 添加角色
  const handleAddRole = () => {
    if (!roleName.trim() || !roleDescription.trim()) {
      alert('请填写角色名称和描述');
      return;
    }

    const newRole: Role = {
      id: `custom-${Date.now()}`,
      name: roleName.trim(),
      description: roleDescription.trim(),
      isBuiltIn: false,
      tags: roleTags, // 新增
      emotionIntensity: roleEmotionIntensity,
      maxResponseLength: roleMaxResponseLength,
      knowledgeBase: roleKnowledgeBase.trim() || undefined,
      model: roleModel.trim() || undefined,
    };

    const updatedRoles = [...customRoles, newRole];
    saveRoles(updatedRoles);

    // 重置表单
    setRoleName('');
    setRoleDescription('');
    setRoleTags([]); // 新增
    setRoleEmotionIntensity(3);
    setRoleMaxResponseLength(180);
    setRoleKnowledgeBase('');
    setRoleModel('');
    setIsGeneratingComplete(false);
    setShowAddForm(false);
  };

  const handleApplyTemplate = (template: Pick<Role, 'name' | 'description' | 'tags' | 'emotionIntensity' | 'maxResponseLength' | 'knowledgeBase' | 'model'>) => {
    setRoleName(template.name);
    setRoleDescription(template.description);
    setRoleTags(template.tags ?? []);
    setRoleEmotionIntensity(template.emotionIntensity ?? 3);
    setRoleMaxResponseLength(template.maxResponseLength ?? 180);
    setRoleKnowledgeBase(template.knowledgeBase ?? '');
    setRoleModel(template.model ?? '');
    setIsGeneratingComplete(false);
  };

  // 删除角色
  const handleDeleteRole = (roleId: string) => {
    if (confirm('确定要删除这个角色吗？')) {
      const updatedRoles = customRoles.filter((r) => r.id !== roleId);
      saveRoles(updatedRoles);
    }
  };

  // 格式化显示描述
  const formatDescription = (description: string) => {
    return description.split('\n').map((line, index) => {
      if (line.trim().length === 0) return null;
      return (
        <div key={index} className="mb-2 text-sm text-gray-700 leading-relaxed">
          {line}
        </div>
      );
    });
  };

  return (
    <div className="min-h-screen bg-linear-to-b from-gray-50 to-gray-100 pb-20 w-full max-w-md md:max-w-xl lg:max-w-2xl mx-auto">
      {/* 顶部导航栏 */}
      <div className="sticky top-0 z-50 bg-white border-b border-gray-200 px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between shadow-sm safe-area-pt">
        <button onClick={onBack} className="text-gray-600">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="text-sm sm:text-base font-semibold text-gray-900">角色管理</div>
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
      <div className="px-3 sm:px-4 pt-5 sm:pt-6 pb-24">
        <div className="text-lg sm:text-xl font-bold text-gray-900 mb-5 sm:mb-6">自定义角色管理</div>

        {/* 角色列表 */}
        {customRoles.length === 0 && !showAddForm && (
          <div className="text-center text-gray-500 py-8">暂无自定义角色</div>
        )}

        {customRoles.length > 0 && (
          <div className="space-y-3 sm:space-y-4 mb-5 sm:mb-6">
            {allTags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setSelectedTag('')}
                  className={`px-3 py-1 rounded-full text-xs font-medium border ${
                    selectedTag === '' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-300'
                  }`}
                >
                  全部
                </button>
                {allTags.map((tag) => (
                  <button
                    key={tag}
                    onClick={() => setSelectedTag(tag)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border ${
                      selectedTag === tag ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
            {visibleRoles.map((role) => (
              <div key={role.id} className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
                <div className="flex items-start justify-between mb-3">
                  <div className="text-base sm:text-lg font-semibold text-gray-900">{role.name}</div>
                  <button
                    onClick={() => handleDeleteRole(role.id)}
                    className="text-red-500 hover:text-red-700"
                    aria-label={`删除角色 ${role.name}`}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
                <div className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                  {formatDescription(role.description)}
                </div>
                <div className="mt-2 text-xs text-gray-500">
                  情绪强度：{role.emotionIntensity ?? 3} / 5 · 最大长度：{role.maxResponseLength ?? 180} 字
                </div>
                {role.model && (
                  <div className="mt-1 text-xs text-gray-500">模型：{role.model}</div>
                )}
                {/* 角色标签显示区 */}
                {role.tags && role.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {role.tags.map((tag, tagIndex) => (
                      <span key={tagIndex} className="bg-blue-100 text-blue-800 text-xs font-medium px-2.5 py-0.5 rounded-full">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* 新增角色表单 */}
        {showAddForm && (
          <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm mb-5 sm:mb-6">
            <div className="mb-4">
              <div className="text-sm font-medium text-gray-700 mb-2">角色模板</div>
              <div className="flex flex-wrap gap-2">
                {ROLE_TEMPLATES.map((template) => (
                  <button
                    key={template.name}
                    onClick={() => handleApplyTemplate(template)}
                    className="px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700 hover:bg-gray-200"
                  >
                    {template.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="mb-4">
              <div className="text-sm font-medium text-gray-700 mb-2">角色名称</div>
              <input
                type="text"
                value={roleName}
                onChange={(e) => {
                  setRoleName(e.target.value);
                  setIsGeneratingComplete(false);
                }}
                placeholder="例如：罗永浩"
                className="w-full px-3 py-2.5 rounded-lg border border-gray-300 bg-white text-sm sm:text-base text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-medium text-gray-700">角色描述</div>
                {roleName.trim() && (
                  <button
                    onClick={isGenerating ? undefined : isGeneratingComplete ? handleImproveDescription : handleGenerateDescription}
                    disabled={isGenerating}
                    className={`px-3 py-1 rounded-lg text-sm font-medium transition-all ${isGenerating
                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        : isGeneratingComplete
                          ? 'bg-orange-500 text-white hover:bg-orange-600'
                          : 'bg-yellow-500 text-white hover:bg-yellow-600'
                      }`}
                  >
                    {isGenerating ? '生成中...' : isGeneratingComplete ? 'AI完善' : 'AI生成'}
                  </button>
                )}
              </div>
              <textarea
                value={roleDescription}
                onChange={(e) => {
                  setRoleDescription(e.target.value);
                  setIsGeneratingComplete(false);
                }}
                placeholder="例如:关注回报与风险"
                rows={8}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm sm:text-base text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
              />
            </div>
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-medium text-gray-700">情绪强度</div>
                <span className="text-xs text-gray-600">{roleEmotionIntensity} / 5</span>
              </div>
              <input
                type="range"
                min="1"
                max="5"
                step="1"
                value={roleEmotionIntensity}
                onChange={(e) => setRoleEmotionIntensity(parseInt(e.target.value, 10))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>克制</span>
                <span>激烈</span>
              </div>
            </div>
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-medium text-gray-700">单次发言长度</div>
                <span className="text-xs text-gray-600">{roleMaxResponseLength} 字</span>
              </div>
              <input
                type="range"
                min="80"
                max="320"
                step="20"
                value={roleMaxResponseLength}
                onChange={(e) => setRoleMaxResponseLength(parseInt(e.target.value, 10))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>简短</span>
                <span>详细</span>
              </div>
            </div>
            <div className="mb-4">
              <div className="text-sm font-medium text-gray-700 mb-2">角色知识库（可选）</div>
              <textarea
                value={roleKnowledgeBase}
                onChange={(e) => setRoleKnowledgeBase(e.target.value)}
                placeholder="例如：相关经验、资料链接、关键事实摘要"
                rows={4}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm sm:text-base text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
              />
            </div>
            <div className="mb-4">
              <div className="text-sm font-medium text-gray-700 mb-2">使用模型（可选）</div>
              <input
                type="text"
                value={roleModel}
                onChange={(e) => setRoleModel(e.target.value)}
                placeholder="例如：deepseek-reasoner 或 deepseek-chat"
                className="w-full px-3 py-2.5 rounded-lg border border-gray-300 bg-white text-sm sm:text-base text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              <div className="text-xs text-gray-500 mt-1">留空则使用全局默认模型</div>
            </div>
            {/* 角色标签输入区 */}
            <div className="mb-4">
              <div className="text-sm font-medium text-gray-700 mb-2">角色标签 (可选，逗号分隔)</div>
              <input
                type="text"
                value={roleTags.join(', ')}
                onChange={(e) => setRoleTags(e.target.value.split(',').map((tag) => tag.trim()).filter((tag) => tag.length > 0))}
                placeholder="例如：企业家, 风险投资人"
                className="w-full px-3 py-2.5 rounded-lg border border-gray-300 bg-white text-sm sm:text-base text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div className="mb-4">
              <div className="text-sm font-medium text-gray-700 mb-2">角色预览</div>
              <div className="rounded-lg border border-dashed border-gray-300 p-3 bg-gray-50">
                <div className="text-sm font-semibold text-gray-900 mb-1">
                  {roleName.trim() || '角色名称'}
                </div>
                <div className="text-xs text-gray-600 leading-relaxed">
                  {roleDescription.trim().length > 0 ? formatDescription(roleDescription) : '角色描述将显示在这里'}
                </div>
                {roleTags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {roleTags.map((tag, index) => (
                      <span key={index} className="bg-blue-100 text-blue-800 text-xs font-medium px-2.5 py-0.5 rounded-full">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                {roleKnowledgeBase.trim().length > 0 && (
                  <div className="mt-2 text-xs text-gray-500 whitespace-pre-wrap">
                    {roleKnowledgeBase}
                  </div>
                )}
              </div>
            </div>
            <button
              onClick={handleAddRole}
              disabled={!roleName.trim() || !roleDescription.trim()}
              className="w-full py-3 rounded-xl bg-linear-to-r from-yellow-400 via-orange-400 to-yellow-500 text-white font-semibold text-sm sm:text-base shadow-lg hover:shadow-xl transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              确定添加
            </button>
          </div>
        )}

        {/* 新增角色按钮 */}
        {!showAddForm && (
          <button
            onClick={() => {
              setShowAddForm(true);
              setRoleName('');
              setRoleDescription('');
              setRoleTags([]);
              setRoleEmotionIntensity(3);
              setRoleMaxResponseLength(180);
              setRoleKnowledgeBase('');
              setRoleModel('');
              setIsGeneratingComplete(false);
            }}
            className="fixed bottom-20 right-4 w-14 h-14 rounded-full bg-linear-to-r from-yellow-400 via-orange-400 to-yellow-500 text-white text-2xl font-bold shadow-lg hover:shadow-xl transition-all active:scale-95 flex items-center justify-center"
          >
            +
          </button>
        )}
      </div>

      {/* 底部导航栏：主页即返回角色选择 */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-around w-full max-w-md md:max-w-xl lg:max-w-2xl mx-auto shadow-lg safe-area-pb">
        <button onClick={onNavigateHome ?? onBack} className="flex flex-col items-center gap-1 min-h-[48px] min-w-[48px] justify-center touch-target-min" title="返回主页">
          <svg className="w-6 h-6 text-gray-900" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
          <span className="text-xs sm:text-sm font-medium text-gray-900">主页</span>
        </button>
        <button className="flex flex-col items-center gap-1 min-h-[48px] min-w-[48px] justify-center touch-target-min" title="个人中心">
          <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
          <span className="text-xs sm:text-sm font-medium text-gray-400">个人中心</span>
        </button>
      </div>
    </div>
  );
}
