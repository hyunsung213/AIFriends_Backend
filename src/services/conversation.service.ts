import { ConversationMood, MessageModality, MessageRole, RiskLevel } from "@prisma/client";
import { prisma } from "../config/database";
import { AppError } from "../middlewares/error.middleware";
import { buildCompanionPrompt } from "../utils/prompt";
import { llmService } from "./llm.service";
import { memoryService } from "./memory.service";
import { ragService } from "./rag.service";
import { safetyService } from "./safety.service";
import { voiceAnalysisService } from "./voice-analysis.service";
import { wellbeingSignalService } from "./wellbeing-signal.service";

type SendMessageOptions = {
  modality?: MessageModality;
  audio?: {
    mimeType: string;
    byteSize: number;
    durationMs?: number;
  };
};

export class ConversationService {
  async create(userId: string, mood: ConversationMood) {
    return prisma.conversation.create({
      data: { userId, mood },
      select: { id: true, mood: true, status: true }
    });
  }

  async sendMessage(userId: string, conversationId: string, message: string, options: SendMessageOptions = {}) {
    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, userId, status: "active" },
      include: {
        messages: {
          orderBy: { createdAt: "desc" },
          take: 10
        }
      }
    });

    if (!conversation) {
      throw new AppError(404, "진행 중인 대화를 찾을 수 없습니다.");
    }

    const modality = options.modality ?? MessageModality.text;
    const riskLevel = safetyService.assessRisk(message);
    const userMessage = await prisma.conversationMessage.create({
      data: {
        conversationId,
        userId,
        role: MessageRole.user,
        content: message,
        modality,
        audioMetadata: options.audio
          ? {
              mimeType: options.audio.mimeType,
              byteSize: options.audio.byteSize,
              durationMs: options.audio.durationMs
            }
          : undefined
      }
    });

    await this.recordObservations({
      userId,
      conversationId,
      messageId: userMessage.id,
      message,
      modality,
      audio: options.audio
    });

    if (riskLevel === "high" || riskLevel === "critical") {
      const reply = safetyService.safetyReply();
      await this.persistAssistantAndEmotion({
        conversationId,
        userId,
        reply,
        riskLevel,
        topics: ["위험 발언"],
        primaryEmotion: "걱정"
      });

      return {
        reply,
        riskLevel,
        usedMemories: []
      };
    }

    const context = await ragService.buildContext({
      userId,
      message,
      mood: conversation.mood
    });

    const prompt = buildCompanionPrompt({
      profile: {
        preferredCall: context.user?.preferredCall,
        speechStyle: context.profile?.speechStyle,
        likes: context.profile?.likes,
        familyNotes: context.profile?.familyNotes,
        importantNotes: context.profile?.importantNotes
      },
      mood: conversation.mood,
      recentMessages: conversation.messages.reverse().map((item) => ({
        role: item.role,
        content: item.content
      })),
      memories: context.memories,
      guides: context.guides,
      userMessage: message
    });

    const reply = await llmService.generateReply(prompt);
    await this.persistAssistantAndEmotion({
      conversationId,
      userId,
      reply,
      riskLevel,
      topics: this.inferTopics(message),
      primaryEmotion: this.inferPrimaryEmotion(message, conversation.mood)
    });

    return {
      reply,
      riskLevel,
      usedMemories: context.memories
    };
  }

  async end(userId: string, conversationId: string) {
    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, userId },
      include: {
        messages: { orderBy: { createdAt: "asc" } }
      }
    });

    if (!conversation) {
      throw new AppError(404, "대화를 찾을 수 없습니다.");
    }

    const summary = await llmService.summarizeConversation(conversation.messages);
    await prisma.conversation.update({
      where: { id: conversationId },
      data: {
        status: "summarized",
        endedAt: new Date(),
        summary
      }
    });

    const memoryCandidates = await memoryService.createCandidates(conversationId, userId);
    return { summary, memoryCandidates };
  }

  private async recordObservations(input: {
    userId: string;
    conversationId: string;
    messageId: string;
    message: string;
    modality: MessageModality;
    audio?: {
      mimeType: string;
      byteSize: number;
      durationMs?: number;
    };
  }) {
    await wellbeingSignalService.analyzeAndStore({
      userId: input.userId,
      conversationId: input.conversationId,
      messageId: input.messageId,
      text: input.message,
      source: input.modality
    });

    if (input.modality === MessageModality.audio && input.audio) {
      await voiceAnalysisService.record({
        userId: input.userId,
        conversationId: input.conversationId,
        messageId: input.messageId,
        transcript: input.message,
        mimeType: input.audio.mimeType,
        byteSize: input.audio.byteSize,
        durationMs: input.audio.durationMs
      });
    }
  }

  private async persistAssistantAndEmotion(input: {
    conversationId: string;
    userId: string;
    reply: string;
    riskLevel: RiskLevel;
    topics: string[];
    primaryEmotion: string;
  }) {
    await prisma.$transaction([
      prisma.conversationMessage.create({
        data: {
          conversationId: input.conversationId,
          userId: input.userId,
          role: MessageRole.assistant,
          content: input.reply,
          modality: MessageModality.text
        }
      }),
      prisma.emotionLog.create({
        data: {
          conversationId: input.conversationId,
          userId: input.userId,
          primaryEmotion: input.primaryEmotion,
          secondaryEmotion: null,
          emotionIntensity: input.riskLevel === "medium" ? 3 : input.riskLevel === "low" ? 1 : 5,
          topics: input.topics,
          riskLevel: input.riskLevel
        }
      }),
      prisma.conversation.update({
        where: { id: input.conversationId },
        data: { riskLevel: input.riskLevel }
      })
    ]);
  }

  private inferPrimaryEmotion(message: string, mood: ConversationMood) {
    if (message.includes("외롭") || mood === "lonely") return "외로움";
    if (message.includes("그립") || mood === "memory") return "그리움";
    if (message.includes("걱정") || mood === "worry") return "걱정";
    if (message.includes("피곤") || message.includes("잠") || mood === "sleep") return "피로함";
    if (message.includes("고맙") || message.includes("좋")) return "고마움";
    return "평온함";
  }

  private inferTopics(message: string) {
    const topics = [];
    if (message.includes("가족") || message.includes("딸") || message.includes("아들")) topics.push("가족");
    if (message.includes("잠") || message.includes("밤")) topics.push("수면");
    if (message.includes("산책") || message.includes("운동")) topics.push("건강");
    if (message.includes("외롭") || message.includes("허전")) topics.push("외로움");
    if (message.includes("걱정")) topics.push("걱정");
    return topics.length > 0 ? topics : ["일상"];
  }
}

export const conversationService = new ConversationService();