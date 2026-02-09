import { MeetingData } from '../types/meeting';

export const mockMeetingData: MeetingData = {
  meeting_title: "是否应该辞职去创业？",
  participants: [
    {
      id: "momo",
      name: "Momo",
      emoji: "👤",
      color: "pink",
      position: "top-left",
    },
    {
      id: "neo",
      name: "Neo",
      emoji: "🤖",
      color: "green",
      position: "bottom-left",
    },
    {
      id: "oldk",
      name: "Old K",
      emoji: "👔",
      color: "slate",
      position: "top-right",
    },
    {
      id: "lin",
      name: "Lin",
      emoji: "🧠",
      color: "yellow",
      position: "bottom-right",
    },
  ],
  dialogue: [
    {
      speaker_id: "momo",
      content: "兄弟，这还用想？直接冲啊！💪 你现在这个破工作有什么意思？每天996，老板画大饼，工资还不够买奶茶的！",
      mood: "excited",
    },
    {
      speaker_id: "oldk",
      content: "Momo，你这种想法就是典型的年轻人冲动！你知道创业失败率是多少吗？90%！你算过ROI吗？算过现金流吗？",
      mood: "angry",
    },
    {
      speaker_id: "neo",
      content: "Old K说得对，但也不全对。关键看你的技术栈和产品逻辑。如果你有MVP，有技术壁垒，那可以试试。但如果没有，就是送人头。",
      mood: "analytical",
    },
    {
      speaker_id: "lin",
      content: "我想问一个问题：你真正害怕的是什么？是害怕失败，还是害怕错过机会？你内心深处是不是觉得现在的工作在消耗你的灵魂？",
      mood: "empathetic",
    },
    {
      speaker_id: "momo",
      content: "Lin说得太对了！我就是觉得现在的工作在消耗我！每天重复那些没意义的事情，我快疯了！😤",
      mood: "frustrated",
    },
    {
      speaker_id: "oldk",
      content: "情绪不能当饭吃！你算过吗？如果你现在月薪2万，一年24万。创业失败后，你还能找到这样的工作吗？机会成本你考虑过吗？",
      mood: "angry",
    },
    {
      speaker_id: "neo",
      content: "等等，Old K的逻辑有问题。如果按照你的算法，所有人都不应该创业了。但问题是，你现在的工作有成长空间吗？技术栈会过时吗？",
      mood: "analytical",
    },
    {
      speaker_id: "lin",
      content: "我觉得你们都在回避核心问题。真正的问题是：你准备好承担失败的风险了吗？不是财务风险，而是心理风险。你能接受3年后的自己可能一无所有吗？",
      mood: "empathetic",
    },
  ],
  conclusion: {
    verdict: "这是一个需要深度思考的决定，涉及财务、心理和技术多个维度。",
    risk_score: 75,
  },
};
