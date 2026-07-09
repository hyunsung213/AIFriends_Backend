import bcrypt from "bcrypt";
import {
  ConversationMood,
  ConversationStatus,
  MemoryType,
  MessageModality,
  MessageRole,
  ReportType,
  RiskLevel
} from "@prisma/client";
import { prisma } from "../config/database";
import { embeddingService } from "../services/embedding.service";

const DEMO_EMAIL = "demo.youngja@example.com";
const DEMO_PASSWORD = "Demo1234!";
const SALT_ROUNDS = 12;

const memories: Array<{ type: MemoryType; content: string; importance: number }> = [
  {
    type: MemoryType.core,
    content: "이름은 김영자이고 1952년생이며, 스스로를 차분하고 정 많은 사람이라고 여긴다.",
    importance: 5
  },
  {
    type: MemoryType.core,
    content: "불교 신앙이 익숙하고 마음이 복잡할 때 조용히 염불하거나 절에 다녀오면 안정감을 느낀다.",
    importance: 4
  },
  {
    type: MemoryType.semantic,
    content: "딸 민지는 인천에 살고 있고, 바빠 보여 먼저 연락하는 것을 망설일 때가 있다.",
    importance: 5
  },
  {
    type: MemoryType.semantic,
    content: "젊은 시절 서울에 올라와 양장점에서 일했고, 옷감과 디자인 이야기를 하면 표정이 밝아진다.",
    importance: 4
  },
  {
    type: MemoryType.procedural,
    content: "존댓말과 '선생님'이라는 호칭을 편하게 느끼며, 짧고 다정한 문장을 선호한다.",
    importance: 5
  },
  {
    type: MemoryType.procedural,
    content: "아침 6시쯤 일어나 따뜻한 차를 마시고, 날씨가 괜찮으면 10분 정도 산책하면 기분이 나아진다.",
    importance: 4
  },
  {
    type: MemoryType.procedural,
    content: "밤 9시 이후 집이 조용해지면 공허함과 외로움이 커지는 패턴이 있다.",
    importance: 5
  },
  {
    type: MemoryType.episodic,
    content: "최근 노인정에서 친한 친구와 말다툼을 한 뒤 하루 종일 마음이 무거웠다고 이야기했다.",
    importance: 4
  },
  {
    type: MemoryType.episodic,
    content: "지난주 딸에게 먼저 안부 문자를 보냈고, 짧은 답장을 받고도 마음이 조금 놓였다고 말했다.",
    importance: 4
  },
  {
    type: MemoryType.procedural,
    content: "트로트, 국화 화분, 따뜻한 보리차, 시장에서 장보는 이야기를 좋아한다.",
    importance: 3
  }
];

const demoConversations = [
  {
    mood: ConversationMood.lonely,
    primaryEmotion: "외로움",
    topics: ["외로움", "밤 시간", "가족"],
    summary: {
      todayMind: "밤 시간이 되며 집이 조용해져 외로움이 커졌고 딸 생각이 많이 났다.",
      topics: ["외로움", "딸", "밤 시간"],
      suggestedAction: "내일 오전 딸에게 짧은 안부 문자를 보내보기"
    },
    messages: [
      { role: MessageRole.user, content: "밤만 되면 집이 너무 조용해서 마음이 허전해요." },
      { role: MessageRole.assistant, content: "그 조용함이 마음에 크게 닿으셨군요. 밤에 특히 어떤 생각이 가장 오래 머무르세요?" }
    ]
  },
  {
    mood: ConversationMood.memory,
    primaryEmotion: "그리움",
    topics: ["추억", "양장점", "젊은 시절"],
    summary: {
      todayMind: "젊은 시절 양장점에서 일하던 기억을 떠올리며 그리움과 자부심을 함께 느꼈다.",
      topics: ["추억", "일", "자부심"],
      suggestedAction: "오래된 사진이나 옷감 기억을 하나 떠올려보기"
    },
    messages: [
      { role: MessageRole.user, content: "예전에 양장점에서 일할 때가 가끔 생각나요." },
      { role: MessageRole.assistant, content: "그 시절 손끝으로 옷감을 만지던 기억이 남아 있으시군요. 어떤 옷을 만들 때 가장 뿌듯하셨어요?" }
    ]
  },
  {
    mood: ConversationMood.worry,
    primaryEmotion: "걱정",
    topics: ["가족", "딸", "연락"],
    summary: {
      todayMind: "딸이 바쁜 것 같아 먼저 연락하기를 망설였지만, 연결되고 싶은 마음도 함께 있었다.",
      topics: ["가족", "연락", "걱정"],
      suggestedAction: "부담 없는 한 문장 안부를 보내보기"
    },
    messages: [
      { role: MessageRole.user, content: "딸이 바쁠까 봐 연락하기가 좀 미안해요." },
      { role: MessageRole.assistant, content: "딸을 배려하는 마음이 크셔서 더 조심스러우셨군요. 아주 짧은 안부라면 선생님 마음에는 어떠실까요?" }
    ]
  }
];

async function storeEmbedding(memoryId: string, content: string) {
  try {
    const embedding = await embeddingService.embed(content);
    const vector = `[${embedding.join(",")}]`;
    await prisma.$executeRawUnsafe("UPDATE memory_items SET embedding = $1::vector WHERE id = $2", vector, memoryId);
  } catch (error) {
    console.warn(`Skipped embedding for memory ${memoryId}:`, error instanceof Error ? error.message : error);
  }
}

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, SALT_ROUNDS);

  const existingUser = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (existingUser) {
    await prisma.refreshToken.deleteMany({ where: { userId: existingUser.id } });
    await prisma.report.deleteMany({ where: { userId: existingUser.id } });
    await prisma.psychologicalSignal.deleteMany({ where: { userId: existingUser.id } });
    await prisma.voiceAnalysis.deleteMany({ where: { userId: existingUser.id } });
    await prisma.emotionLog.deleteMany({ where: { userId: existingUser.id } });
    await prisma.memoryItem.deleteMany({ where: { userId: existingUser.id } });
    await prisma.conversationMessage.deleteMany({ where: { userId: existingUser.id } });
    await prisma.conversation.deleteMany({ where: { userId: existingUser.id } });
  }

  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {
      passwordHash,
      name: "김영자",
      preferredCall: "선생님",
      birthYear: 1952,
      deletedAt: null
    },
    create: {
      email: DEMO_EMAIL,
      passwordHash,
      name: "김영자",
      preferredCall: "선생님",
      birthYear: 1952
    }
  });

  await prisma.userProfile.upsert({
    where: { userId: user.id },
    update: {
      speechStyle: "다정하고 짧게, 존댓말로",
      memorySaveConsent: true,
      reportConsent: true,
      guardianShareConsent: false,
      saveRawMessages: true,
      likes: "트로트, 국화 화분, 따뜻한 보리차, 산책, 시장 구경",
      familyNotes: "딸 민지는 인천에 살고 있으며 바쁜 편이라 먼저 연락하기를 망설임",
      importantNotes: "밤 9시 이후 외로움이 커지고, 양장점에서 일하던 젊은 시절 이야기를 좋아함"
    },
    create: {
      userId: user.id,
      speechStyle: "다정하고 짧게, 존댓말로",
      memorySaveConsent: true,
      reportConsent: true,
      guardianShareConsent: false,
      saveRawMessages: true,
      likes: "트로트, 국화 화분, 따뜻한 보리차, 산책, 시장 구경",
      familyNotes: "딸 민지는 인천에 살고 있으며 바쁜 편이라 먼저 연락하기를 망설임",
      importantNotes: "밤 9시 이후 외로움이 커지고, 양장점에서 일하던 젊은 시절 이야기를 좋아함"
    }
  });

  for (const item of memories) {
    const memory = await prisma.memoryItem.create({
      data: {
        userId: user.id,
        type: item.type,
        content: item.content,
        importance: item.importance,
        isUserApproved: true,
        metadata: {
          seeded: true,
          demoPersona: "kim-youngja",
          memoryArchitecture: "core-semantic-procedural-episodic"
        }
      }
    });
    await storeEmbedding(memory.id, item.content);
  }

  const now = new Date();
  for (let index = 0; index < demoConversations.length; index += 1) {
    const item = demoConversations[index];
    const startedAt = new Date(now);
    startedAt.setDate(now.getDate() - (demoConversations.length - index));

    const conversation = await prisma.conversation.create({
      data: {
        userId: user.id,
        mood: item.mood,
        status: ConversationStatus.summarized,
        startedAt,
        endedAt: new Date(startedAt.getTime() + 1000 * 60 * 8),
        summary: item.summary,
        riskLevel: RiskLevel.low
      }
    });

    for (const message of item.messages) {
      await prisma.conversationMessage.create({
        data: {
          conversationId: conversation.id,
          userId: user.id,
          role: message.role,
          content: message.content,
          modality: MessageModality.text,
          createdAt: startedAt
        }
      });
    }

    await prisma.emotionLog.create({
      data: {
        userId: user.id,
        conversationId: conversation.id,
        primaryEmotion: item.primaryEmotion,
        emotionIntensity: item.primaryEmotion === "외로움" ? 3 : 2,
        topics: item.topics,
        riskLevel: RiskLevel.low,
        createdAt: startedAt
      }
    });
  }

  await prisma.report.create({
    data: {
      userId: user.id,
      type: ReportType.weekly,
      periodStart: new Date(now.getTime() - 1000 * 60 * 60 * 24 * 6),
      periodEnd: now,
      summary: "이번 주 관찰된 대화 경향은 밤 시간의 외로움, 딸과의 연결 욕구, 젊은 시절 일에 대한 긍정적 회상이 함께 나타났습니다.",
      content: {
        summary: "이번 주 관찰된 대화 경향은 밤 시간의 외로움, 딸과의 연결 욕구, 젊은 시절 일에 대한 긍정적 회상이 함께 나타났습니다.",
        emotions: [
          { name: "외로움", percentage: 40 },
          { name: "그리움", percentage: 30 },
          { name: "걱정", percentage: 30 }
        ],
        frequentTopics: ["딸", "밤 시간", "양장점", "산책"],
        positiveSignals: ["젊은 시절 양장점 기억을 이야기할 때 자부심과 생기가 나타났습니다."],
        suggestions: ["밤 9시 전에 짧은 산책이나 따뜻한 차 루틴 만들기", "딸에게 부담 없는 한 문장 안부 보내기"]
      }
    }
  });

  console.log("Demo persona seeded successfully.");
  console.log(`email=${DEMO_EMAIL}`);
  console.log(`password=${DEMO_PASSWORD}`);
  console.log(`userId=${user.id}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });