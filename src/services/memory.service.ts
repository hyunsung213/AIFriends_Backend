import { MemoryType } from "@prisma/client";
import { prisma } from "../config/database";
import { AppError } from "../middlewares/error.middleware";
import { embeddingService } from "./embedding.service";
import { llmService } from "./llm.service";

const memoryTypes = new Set(Object.values(MemoryType));
const legacyTypeMap: Partial<Record<MemoryType, MemoryType>> = {
  preference: MemoryType.procedural,
  family: MemoryType.semantic,
  emotion_pattern: MemoryType.procedural,
  life_event: MemoryType.episodic,
  routine: MemoryType.procedural,
  concern: MemoryType.semantic,
  positive_resource: MemoryType.procedural
};

export class MemoryService {
  async createCandidates(conversationId: string, userId: string) {
    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, userId },
      include: { messages: { orderBy: { createdAt: "asc" } } }
    });

    if (!conversation) {
      throw new AppError(404, "대화를 찾을 수 없습니다.");
    }

    const candidates = await llmService.createMemoryCandidates(conversation.messages);
    return candidates
      .filter((item) => item.content && memoryTypes.has(item.type as MemoryType))
      .map((item) => ({
        content: item.content,
        type: this.normalizeType(item.type as MemoryType),
        importance: this.normalizeImportance(item.importance)
      }));
  }

  async approve(
    userId: string,
    input: { conversationId?: string; items: Array<{ content: string; type: MemoryType; importance?: number }> }
  ) {
    const profile = await prisma.userProfile.findUnique({ where: { userId } });
    if (!profile?.memorySaveConsent) {
      throw new AppError(403, "장기 기억 저장 동의가 필요합니다.");
    }

    if (input.conversationId) {
      const conversation = await prisma.conversation.findFirst({
        where: { id: input.conversationId, userId }
      });
      if (!conversation) {
        throw new AppError(404, "대화를 찾을 수 없습니다.");
      }
    }

    const saved = [];
    for (const item of input.items) {
      const type = this.normalizeType(item.type);
      const memory = await prisma.memoryItem.create({
        data: {
          userId,
          conversationId: input.conversationId,
          content: item.content,
          type,
          isUserApproved: true,
          importance: this.normalizeImportance(item.importance),
          metadata: {
            memoryArchitecture: "core-semantic-procedural-episodic",
            originalType: item.type
          }
        }
      });

      await this.tryStoreEmbedding(memory.id, item.content);
      saved.push(memory);
    }

    return saved;
  }

  async list(userId: string) {
    return prisma.memoryItem.findMany({
      where: { userId, deletedAt: null, isUserApproved: true },
      orderBy: [{ importance: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        type: true,
        content: true,
        importance: true,
        relevanceScore: true,
        metadata: true,
        createdAt: true,
        updatedAt: true
      }
    });
  }

  async delete(userId: string, memoryId: string) {
    const result = await prisma.memoryItem.updateMany({
      where: { id: memoryId, userId, deletedAt: null },
      data: { deletedAt: new Date() }
    });

    if (result.count === 0) {
      throw new AppError(404, "기억을 찾을 수 없습니다.");
    }
  }

  private normalizeType(type: MemoryType) {
    return legacyTypeMap[type] ?? type;
  }

  private normalizeImportance(value?: number) {
    if (!value || !Number.isFinite(value)) return 1;
    return Math.max(1, Math.min(5, Math.round(value)));
  }

  private async tryStoreEmbedding(memoryId: string, content: string) {
    try {
      const embedding = await embeddingService.embed(content);
      const vector = `[${embedding.join(",")}]`;
      await prisma.$executeRawUnsafe(
        "UPDATE memory_items SET embedding = $1::vector WHERE id = $2",
        vector,
        memoryId
      );
    } catch {
      // pgvector 또는 외부 임베딩이 없어도 MVP API 흐름은 유지한다.
    }
  }
}

export const memoryService = new MemoryService();