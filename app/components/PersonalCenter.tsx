'use client';

import { useState, useEffect, useRef } from 'react';
import { MeetingRecord } from '../types/meeting';
import { useAppSettings } from '../context/AppSettingsContext';

const STORAGE_KEY = 'mirror-table-meeting-records';
const CLOUD_STORAGE_KEY = 'mirror-table-cloud-backup';

function redactText(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\b1[3-9]\d{9}\b/g, '[phone]')
    .replace(/\b\d{17}[\dXx]\b/g, '[id]')
    .replace(/sk-[A-Za-z0-9_-]{10,}/g, '[api_key]');
}

function sanitizeMeetingRecords(records: MeetingRecord[]): MeetingRecord[] {
  return records.map((record) => ({
    ...record,
    meeting_title: redactText(record.meeting_title),
    meeting_background: record.meeting_background ? redactText(record.meeting_background) : record.meeting_background,
    dialogue: record.dialogue.map((item) => ({
      ...item,
      content: redactText(item.content),
    })),
  }));
}

interface PersonalCenterProps {
  onBack: () => void;
  onContinueMeeting?: (record: MeetingRecord) => void;
  onBackToHome?: () => void;
}

export default function PersonalCenter({ onBack, onContinueMeeting, onBackToHome }: PersonalCenterProps) {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [meetingRecords, setMeetingRecords] = useState<MeetingRecord[]>([]);
  const [filteredRecords, setFilteredRecords] = useState<MeetingRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterByDate, setFilterByDate] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [showBackupMenu, setShowBackupMenu] = useState(false);
  const { redactionEnabled, setRedactionEnabled } = useAppSettings();
  const [cloudBackupAt, setCloudBackupAt] = useState<string | null>(null);
  const backupMenuRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭备份菜单
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showBackupMenu && backupMenuRef.current && !backupMenuRef.current.contains(event.target as Node)) {
        setShowBackupMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showBackupMenu]);

  // 从localStorage加载历史记录
  useEffect(() => {
    const loadRecords = () => {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        try {
          const records = JSON.parse(stored) as MeetingRecord[];
          // 按更新时间倒序排列
          const sortedRecords = records.sort((a, b) =>
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
          );
          setMeetingRecords(sortedRecords);
          setFilteredRecords(sortedRecords);
          setIsLoggedIn(true);
        } catch (e) {
          console.error('Failed to load meeting records:', e);
        }
      } else {
        // 如果没有记录，也视为已登录（演示用）
        setIsLoggedIn(true);
        setFilteredRecords([]);
      }
    };

    loadRecords();
    const cloudStored = localStorage.getItem(CLOUD_STORAGE_KEY);
    if (cloudStored) {
      try {
        const parsed = JSON.parse(cloudStored) as { exportTime?: string };
        setCloudBackupAt(parsed.exportTime ?? null);
      } catch (e) {
        console.error('Failed to load cloud backup info:', e);
      }
    }
  }, []);

  // 搜索和筛选功能
  useEffect(() => {
    let filtered = [...meetingRecords];

    // 按关键词搜索（标题和对话内容）
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((record) => {
        // 搜索标题
        if (record.meeting_title.toLowerCase().includes(query)) {
          return true;
        }
        // 搜索对话内容
        const dialogueText = record.dialogue
          .map((d) => d.content)
          .join(' ')
          .toLowerCase();
        if (dialogueText.includes(query)) {
          return true;
        }
        // 搜索参与者名称
        const participantNames = record.participants
          .map((p) => p.name)
          .join(' ')
          .toLowerCase();
        if (participantNames.includes(query)) {
          return true;
        }
        return false;
      });
    }

    // 按时间筛选
    if (filterByDate !== 'all') {
      const now = new Date();
      filtered = filtered.filter((record) => {
        const recordDate = new Date(record.updated_at);
        switch (filterByDate) {
          case 'today':
            return recordDate.toDateString() === now.toDateString();
          case 'week':
            const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            return recordDate >= weekAgo;
          case 'month':
            const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            return recordDate >= monthAgo;
          default:
            return true;
        }
      });
    }

    setFilteredRecords(filtered);
  }, [searchQuery, filterByDate, meetingRecords]);

  // 微信一键登录（模拟）
  const handleWeChatLogin = () => {
    setIsLoggedIn(true);
    // 实际应用中这里会调用微信登录API
  };

  // 格式化时间显示
  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}`;
  };

  // 继续追问
  const handleContinueMeeting = (record: MeetingRecord) => {
    if (onContinueMeeting) {
      onContinueMeeting(record);
    }
  };

  // 获取当前时间
  const getCurrentTime = () => {
    const now = new Date();
    return `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
  };

  // 导出所有数据
  const handleExportData = () => {
    const stored = localStorage.getItem(STORAGE_KEY);
    const customRoles = localStorage.getItem('mirror-table-custom-roles');
    const speechSettings = localStorage.getItem('mirror-table-speech-settings');
    const topicPresets = localStorage.getItem('mirror-table-topic-library');
    const summaryModel = localStorage.getItem('mirror-table-summary-model');
    const apiLogs = localStorage.getItem('mirror-table-api-logs');
    const tokenPrice = localStorage.getItem('mirror-table-token-price');

    const meetingRecords = stored ? (JSON.parse(stored) as MeetingRecord[]) : [];
    const sanitizedRecords = redactionEnabled ? sanitizeMeetingRecords(meetingRecords) : meetingRecords;
    const roles = customRoles ? JSON.parse(customRoles) : [];
    const sanitizedRoles = redactionEnabled
      ? roles.map((role: { description?: string; knowledgeBase?: string }) => ({
          ...role,
          description: role.description ? redactText(role.description) : role.description,
          knowledgeBase: role.knowledgeBase ? redactText(role.knowledgeBase) : role.knowledgeBase,
        }))
      : roles;
    const topics = topicPresets ? JSON.parse(topicPresets) : [];
    const sanitizedTopics = redactionEnabled
      ? topics.map((topic: { title: string; background?: string }) => ({
          ...topic,
          title: redactText(topic.title),
          background: topic.background ? redactText(topic.background) : topic.background,
        }))
      : topics;

    const backupData = {
      version: '1.0',
      exportTime: new Date().toISOString(),
      redacted: redactionEnabled,
      meetingRecords: sanitizedRecords,
      customRoles: sanitizedRoles,
      speechSettings: speechSettings ? JSON.parse(speechSettings) : null,
      topicPresets: sanitizedTopics,
      summaryModel: summaryModel || null,
      apiLogs: apiLogs ? JSON.parse(apiLogs) : [],
      tokenPrice: tokenPrice || null,
    };

    const filename = `mirror-table-backup-${Date.now()}.json`;
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setShowBackupMenu(false);
  };

  // 导入数据
  const handleImportData = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const backupData = JSON.parse(event.target?.result as string);

          // 验证数据格式
          if (!backupData.version || !backupData.meetingRecords) {
            alert('备份文件格式不正确');
            return;
          }

          // 确认导入
          if (!confirm('导入数据将覆盖现有数据，确定要继续吗？')) {
            return;
          }

          // 导入会议记录
          if (backupData.meetingRecords && Array.isArray(backupData.meetingRecords)) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(backupData.meetingRecords));
          }

          // 导入自定义角色
          if (backupData.customRoles && Array.isArray(backupData.customRoles)) {
            localStorage.setItem('mirror-table-custom-roles', JSON.stringify(backupData.customRoles));
          }

          // 导入语音设置
          if (backupData.speechSettings) {
            localStorage.setItem('mirror-table-speech-settings', JSON.stringify(backupData.speechSettings));
          }
          if (backupData.topicPresets && Array.isArray(backupData.topicPresets)) {
            localStorage.setItem('mirror-table-topic-library', JSON.stringify(backupData.topicPresets));
          }
          if (backupData.summaryModel) {
            localStorage.setItem('mirror-table-summary-model', String(backupData.summaryModel));
          }
          if (backupData.apiLogs && Array.isArray(backupData.apiLogs)) {
            localStorage.setItem('mirror-table-api-logs', JSON.stringify(backupData.apiLogs));
          }
          if (backupData.tokenPrice) {
            localStorage.setItem('mirror-table-token-price', String(backupData.tokenPrice));
          }

          // 重新加载数据
          const stored = localStorage.getItem(STORAGE_KEY);
          if (stored) {
            try {
              const records = JSON.parse(stored) as MeetingRecord[];
              const sortedRecords = records.sort((a, b) =>
                new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
              );
              setMeetingRecords(sortedRecords);
              setFilteredRecords(sortedRecords);
            } catch (e) {
              console.error('Failed to load meeting records:', e);
            }
          }

          alert('数据导入成功！');
          setShowBackupMenu(false);
        } catch (e) {
          alert('导入失败：文件格式错误');
          console.error('Import error:', e);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const handleCloudBackup = () => {
    const stored = localStorage.getItem(STORAGE_KEY);
    const customRoles = localStorage.getItem('mirror-table-custom-roles');
    const speechSettings = localStorage.getItem('mirror-table-speech-settings');
    const topicPresets = localStorage.getItem('mirror-table-topic-library');
    const summaryModel = localStorage.getItem('mirror-table-summary-model');
    const apiLogs = localStorage.getItem('mirror-table-api-logs');
    const tokenPrice = localStorage.getItem('mirror-table-token-price');

    const meetingRecords = stored ? (JSON.parse(stored) as MeetingRecord[]) : [];
    const sanitizedRecords = redactionEnabled ? sanitizeMeetingRecords(meetingRecords) : meetingRecords;
    const roles = customRoles ? JSON.parse(customRoles) : [];
    const sanitizedRoles = redactionEnabled
      ? roles.map((role: { description?: string; knowledgeBase?: string }) => ({
          ...role,
          description: role.description ? redactText(role.description) : role.description,
          knowledgeBase: role.knowledgeBase ? redactText(role.knowledgeBase) : role.knowledgeBase,
        }))
      : roles;
    const topics = topicPresets ? JSON.parse(topicPresets) : [];
    const sanitizedTopics = redactionEnabled
      ? topics.map((topic: { title: string; background?: string }) => ({
          ...topic,
          title: redactText(topic.title),
          background: topic.background ? redactText(topic.background) : topic.background,
        }))
      : topics;

    const backupData = {
      version: '1.0',
      exportTime: new Date().toISOString(),
      redacted: redactionEnabled,
      meetingRecords: sanitizedRecords,
      customRoles: sanitizedRoles,
      speechSettings: speechSettings ? JSON.parse(speechSettings) : null,
      topicPresets: sanitizedTopics,
      summaryModel: summaryModel || null,
      apiLogs: apiLogs ? JSON.parse(apiLogs) : [],
      tokenPrice: tokenPrice || null,
    };

    localStorage.setItem(CLOUD_STORAGE_KEY, JSON.stringify(backupData));
    setCloudBackupAt(backupData.exportTime);
    alert('已同步到云端（模拟）');
    setShowBackupMenu(false);
  };

  const handleCloudRestore = () => {
    const stored = localStorage.getItem(CLOUD_STORAGE_KEY);
    if (!stored) {
      alert('云端暂无备份');
      return;
    }
    if (!confirm('将从云端恢复数据并覆盖本地，确定继续吗？')) {
      return;
    }
    try {
      const backupData = JSON.parse(stored);
      if (!backupData.version || !backupData.meetingRecords) {
        alert('云端数据格式不正确');
        return;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(backupData.meetingRecords));
      localStorage.setItem('mirror-table-custom-roles', JSON.stringify(backupData.customRoles || []));
      localStorage.setItem('mirror-table-speech-settings', JSON.stringify(backupData.speechSettings || null));
      localStorage.setItem('mirror-table-topic-library', JSON.stringify(backupData.topicPresets || []));
      if (backupData.summaryModel) {
        localStorage.setItem('mirror-table-summary-model', String(backupData.summaryModel));
      }
      localStorage.setItem('mirror-table-api-logs', JSON.stringify(backupData.apiLogs || []));
      if (backupData.tokenPrice) {
        localStorage.setItem('mirror-table-token-price', String(backupData.tokenPrice));
      }

      const records = backupData.meetingRecords as MeetingRecord[];
      const sortedRecords = records.sort((a, b) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );
      setMeetingRecords(sortedRecords);
      setFilteredRecords(sortedRecords);
      setCloudBackupAt(backupData.exportTime || null);
      alert('云端恢复完成');
      setShowBackupMenu(false);
    } catch (e) {
      alert('云端恢复失败：数据解析错误');
      console.error('Cloud restore error:', e);
    }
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
        <div className="text-sm sm:text-base font-semibold text-gray-900">个人中心</div>
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="relative" ref={backupMenuRef}>
            <button
              onClick={() => setShowBackupMenu(!showBackupMenu)}
              className="text-gray-600 hover:text-gray-900"
              title="数据备份/恢复"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
            </button>
            {showBackupMenu && (
              <div className="absolute right-0 mt-2 w-40 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50">
                <button
                  onClick={handleExportData}
                  className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  导出备份
                </button>
                <button
                  onClick={handleImportData}
                  className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  导入备份
                </button>
                <button
                  onClick={handleCloudBackup}
                  className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  云端同步
                </button>
                <button
                  onClick={handleCloudRestore}
                  className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  云端恢复
                </button>
              </div>
            )}
          </div>
          <div className="w-8 h-8 rounded-full bg-gray-300"></div>
        </div>
      </div>

      {/* 主内容区 */}
      <div className="px-3 sm:px-4 pt-5 sm:pt-6 pb-24">
        {!isLoggedIn ? (
          /* 未登录状态 */
          <div className="text-center py-12">
            <div className="text-gray-600 mb-6">登录后查看历史会议记录</div>
            <button
              onClick={handleWeChatLogin}
              className="px-8 py-3 rounded-lg bg-green-500 text-white font-semibold hover:bg-green-600 transition-colors"
            >
              微信一键登录
            </button>
            <div className="mt-8">
              <div className="text-sm font-medium text-gray-700 mb-3 text-left">我的圆桌</div>
              <div className="text-sm text-gray-500 text-left">暂无会议记录</div>
            </div>
          </div>
        ) : (
          /* 已登录状态 */
          <>
            {/* 用户信息 */}
            <div className="flex items-center gap-3 mb-5 sm:mb-6">
              <div className="w-12 h-12 rounded-full bg-white border-2 border-gray-200 flex items-center justify-center">
                <span className="text-2xl">🦆</span>
              </div>
              <div className="text-sm sm:text-base font-medium text-gray-900">微信用户</div>
            </div>
            <div className="mb-5 text-xs text-gray-500">
              云端备份：{cloudBackupAt ? formatDateTime(cloudBackupAt) : '暂无'}
            </div>
            <div className="mb-5 flex items-center gap-2 text-xs text-gray-600">
              <input
                id="redaction-toggle"
                type="checkbox"
                checked={redactionEnabled}
                onChange={(e) => {
                  const next = e.target.checked;
                  setRedactionEnabled(next);
                }}
                className="h-4 w-4"
              />
              <label htmlFor="redaction-toggle">导出/云端同步脱敏处理</label>
            </div>

            {/* 搜索和筛选区域 */}
            <div className="mb-4">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 mb-3">
                <div className="flex-1 relative">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索会议标题、内容或参与者..."
                    className="w-full px-4 py-2.5 pl-10 rounded-lg border border-gray-300 bg-white text-sm sm:text-base text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <svg
                    className="absolute left-3 top-2.5 w-5 h-5 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className={`px-3 py-2.5 rounded-lg border transition-colors w-full sm:w-auto ${filterByDate !== 'all'
                      ? 'bg-blue-50 border-blue-300 text-blue-700'
                      : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  title="筛选"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                  </svg>
                </button>
              </div>

              {/* 筛选选项 */}
              {showFilters && (
                <div className="mb-3 bg-white rounded-lg border border-gray-200 p-3">
                  <div className="text-xs font-medium text-gray-700 mb-2">时间筛选</div>
                  <div className="flex gap-2 flex-wrap">
                    {(['all', 'today', 'week', 'month'] as const).map((filter) => (
                      <button
                        key={filter}
                        onClick={() => {
                          setFilterByDate(filter);
                          setShowFilters(false);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filterByDate === filter
                            ? 'bg-blue-500 text-white'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                          }`}
                      >
                        {filter === 'all' ? '全部' : filter === 'today' ? '今天' : filter === 'week' ? '本周' : '本月'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 我的圆桌 */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-3">
                <div className="text-sm font-medium text-gray-700">我的圆桌</div>
                {meetingRecords.length > 0 && (
                  <div className="text-sm text-gray-500">
                    {filteredRecords.length === meetingRecords.length
                      ? `共${meetingRecords.length}场`
                      : `显示${filteredRecords.length}/${meetingRecords.length}场`}
                  </div>
                )}
              </div>

              {/* 历史记录列表 */}
              {meetingRecords.length === 0 ? (
                <div className="text-sm text-gray-500 py-8 text-center">暂无会议记录</div>
              ) : filteredRecords.length === 0 ? (
                <div className="text-sm text-gray-500 py-8 text-center">
                  {searchQuery || filterByDate !== 'all' ? '没有找到匹配的会议记录' : '暂无会议记录'}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredRecords.map((record) => (
                    <div
                      key={record.id}
                      onClick={() => handleContinueMeeting(record)}
                      className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm cursor-pointer hover:shadow-md transition-shadow"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <div className="text-sm sm:text-base font-semibold text-gray-900 mb-2 line-clamp-2">
                            {searchQuery && record.meeting_title.toLowerCase().includes(searchQuery.toLowerCase()) ? (
                              <span>
                                {record.meeting_title.split(new RegExp(`(${searchQuery})`, 'gi')).map((part, i) =>
                                  part.toLowerCase() === searchQuery.toLowerCase() ? (
                                    <mark key={i} className="bg-yellow-200">{part}</mark>
                                  ) : (
                                    part
                                  )
                                )}
                              </span>
                            ) : (
                              record.meeting_title
                            )}
                          </div>
                          <div className="flex items-center gap-4 text-xs text-gray-500">
                            <span>发言: {record.speech_count}</span>
                            <span>·</span>
                            <span>角色: {record.role_count}</span>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          <span className="px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700 border border-green-200">
                            {record.status}
                          </span>
                          <span className="text-xs text-gray-400">
                            {formatDateTime(record.updated_at)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* 底部导航栏 */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-around w-full max-w-md md:max-w-xl lg:max-w-2xl mx-auto shadow-lg safe-area-pb">
        <button onClick={() => onBackToHome?.()} className="flex flex-col items-center gap-1 min-h-[48px] min-w-[48px] justify-center touch-target-min" title="主页">
          <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
          <span className="text-xs sm:text-sm font-medium text-gray-400">主页</span>
        </button>
        <button className="flex flex-col items-center gap-1 min-h-[48px] min-w-[48px] justify-center touch-target-min" title="个人中心">
          <svg className="w-6 h-6 text-gray-900" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
          <span className="text-xs sm:text-sm font-medium text-gray-900">个人中心</span>
        </button>
      </div>
    </div>
  );
}
