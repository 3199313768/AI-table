'use client';

import { useState } from 'react';
import RoundtableDiscussion from './components/RoundtableDiscussion';
import RoleSelection from './components/RoleSelection';
import PersonalCenter from './components/PersonalCenter';
import { Role, Participant, MeetingRecord } from './types/meeting';
import { BUILT_IN_ROLES, ROLE_TO_PARTICIPANT_CONFIG, POSITION_ORDER } from './constants/roles';

const STORAGE_KEY = 'mirror-table-custom-roles';

function convertRolesToParticipants(roleIds: string[], allRoles: Role[]): Participant[] {
  const selectedRoles = allRoles.filter((role) => roleIds.includes(role.id));
  return selectedRoles.map((role, index) => {
    const config = ROLE_TO_PARTICIPANT_CONFIG[role.id] || {
      emoji: role.emoji || '👤',
      color: role.color || 'gray',
    };
    const position = POSITION_ORDER[index % POSITION_ORDER.length];
    return {
      id: role.id,
      name: role.name,
      emoji: config.emoji,
      color: config.color,
      position,
      description: role.description,
      emotionIntensity: role.emotionIntensity,
      maxResponseLength: role.maxResponseLength,
      knowledgeBase: role.knowledgeBase,
      model: role.model,
    };
  });
}

function getAllRoles(): Role[] {
  const customRoles: Role[] = [];
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as Role[];
        customRoles.push(...parsed);
      } catch (e) {
        console.error('Failed to load custom roles:', e);
      }
    }
  }
  return [...BUILT_IN_ROLES, ...customRoles];
}

function applyRoleMemory(participants: Participant[], record: MeetingRecord | null): Participant[] {
  if (!record?.role_memory) return participants;
  return participants.map((participant) => {
    const memory = record.role_memory?.[participant.id];
    if (!memory?.last_content) return participant;
    const mood = memory.last_mood ? `情绪：${memory.last_mood}` : '情绪：未知';
    return {
      ...participant,
      memory: `上次发言：${memory.last_content}\n${mood}`,
    };
  });
}

export default function Home() {
  const [showMeetingRoom, setShowMeetingRoom] = useState(false);
  const [showPersonalCenter, setShowPersonalCenter] = useState(false);
  const [meetingIssue, setMeetingIssue] = useState('');
  const [meetingBackground, setMeetingBackground] = useState('');
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [continueFromRecord, setContinueFromRecord] = useState<MeetingRecord | null>(null);

  const handleStartMeeting = (issue: string, roleIds: string[], background: string) => {
    setMeetingIssue(issue);
    setMeetingBackground(background);
    setSelectedRoleIds(roleIds);
    setContinueFromRecord(null);
    setShowMeetingRoom(true);
  };

  const handleBackToSelection = () => {
    setShowMeetingRoom(false);
    setContinueFromRecord(null);
  };

  const handleContinueMeeting = (record: MeetingRecord) => {
    // 保存记录ID到sessionStorage，以便RoundtableDiscussion组件识别
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('continue-meeting-id', record.id);
    }
    setContinueFromRecord(record);
    setMeetingIssue(record.meeting_title);
    setMeetingBackground(record.meeting_background ?? '');
    setSelectedRoleIds(record.participants.map((p) => p.id));
    setShowPersonalCenter(false);
    setShowMeetingRoom(true);
  };

  if (showPersonalCenter) {
    return (
      <PersonalCenter
        onBack={() => setShowPersonalCenter(false)}
        onContinueMeeting={handleContinueMeeting}
        onBackToHome={() => setShowPersonalCenter(false)}
      />
    );
  }

  if (showMeetingRoom) {
    const allRoles = getAllRoles();
    let participants: Participant[];
    let initialDialogue = undefined;
    
    if (continueFromRecord) {
      // 从历史记录继续，使用记录中的参与者和对话
      participants = applyRoleMemory(continueFromRecord.participants, continueFromRecord);
      initialDialogue = continueFromRecord.dialogue;
    } else {
      // 新会议，从角色转换
      participants = convertRolesToParticipants(selectedRoleIds, allRoles);
    }
    
    return (
      <RoundtableDiscussion
        initialIssue={meetingIssue}
        initialBackground={meetingBackground}
        initialParticipants={participants}
        initialDialogue={initialDialogue}
        onBack={handleBackToSelection}
      />
    );
  }

  return (
    <RoleSelection
      onStart={handleStartMeeting}
      onShowPersonalCenter={() => setShowPersonalCenter(true)}
      onBackToHome={() => {
        // 如果已经在主页，不需要操作
        setShowPersonalCenter(false);
        setShowMeetingRoom(false);
      }}
    />
  );
}
