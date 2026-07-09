import { ConversationMood, MemoryItem, MemoryType } from "@prisma/client";
import { prisma } from "../config/database";
import { embeddingService } from "./embedding.service";

const commonGuides = [
  {
    title: "외로움 대화 가이드",
    content:
      "외로움을 표현하는 고령 사용자에게는 감정을 부정하지 말고, 바로 해결책을 제시하지 않는다. 먼저 공감하고, 외로움을 느끼는 시간대와 상황을 부드럽게 묻는다."
  },
  {
    title: "가족 관련 고민 대화 가이드",
    content:
      "가족 이야기는 판단하지 않고 사용자의 마음을 먼저 반영한다. 연락을 강요하지 말고 사용자가 편한 작은 표현부터 떠올리도록 돕는다."
  },
  {
    title: "추억 회상 대화 가이드",
    content:
      "추억을 말할 때는 세부 장면, 사람, 계절, 냄새처럼 부드러운 단서를 묻는다. 기억이 틀렸다고 지적하지 않는다."
  },
  {
    title: "수면 전 대화 가이드",
    content:
      "잠들기 전에는 복잡한 조언보다 짧고 안정적인 문장을 사용한다. 오늘 버틴 점을 인정하고 몸의 긴장을 내려놓는 방향으로 말한다."
  },
  {
    title: "은퇴 후 무기력 대화 가이드",
    content:
      "무기력에는 성취 압박을 주지 않는다. 이전의 역할을 존중하고 오늘 가능한 아주 작은 루틴을 함께 찾는다."
  },
  {
    title: "간접 질문 대화 가이드",
    content:
      "감정을 직접 묻기 부담스러워할 때는 다른 어르신들의 사례나 날씨, 하루 장면을 빌려 우회적으로 묻는다. 왜냐고 추궁하지 않는다."
  },
  {
    title: "해결 중심 질문 가이드",
    content:
      "문제보다 사용자가 버텨온 힘, 작은 루틴, 과거에 이겨낸 방법을 부드럽게 묻고 긍정 자원을 강화한다."
  },
  {
    title: "순환 질문 가이드",
    content:
      "가족이나 이웃 이야기가 나오면 상대를 평가하지 않고, 그 말이 사용자 마음에 어떻게 닿았는지와 털어놓을 지지 자원이 있는지 묻는다."
  },
  {
    title: "위험 발언 대응 가이드",
    content:
      "극단 선택, 과다 복용, 생명 위협 표현이 있으면 즉시 안전 안내로 전환한다. 119, 응급실, 가까운 사람에게 연락하도록 안내한다."
  }
];

const typeLabels: Record<MemoryType, string> = {
  core: "핵심 기억",
  semantic: "의미 기억",
  procedural: "절차적 기억",
  episodic: "일화적 기억",
  preference: "절차적 기억",
  family: "의미 기억",
  emotion_pattern: "절차적 기억",
  life_event: "일화적 기억",
  routine: "절차적 기억",
  concern: "의미 기억",
  positive_resource: "절차적 기억"
};

export class RagService {
  async buildContext(input: { userId: string; message: string; mood: ConversationMood }) {
    const [user, memories, guides] = await Promise.all([
      prisma.user.findUnique({
        where: { id: input.userId },
        select: {
          preferredCall: true,
          profile: true
        }
      }),
      this.searchMemories(input.userId, input.message),
      this.searchGuides(input.message, input.mood)
    ]);

    return {
      user,
      profile: user?.profile,
      memories,
      guides
    };
  }

  async searchMemories(userId: string, message: string) {
    const stableMemories = await prisma.memoryItem.findMany({
      where: {
        userId,
        isUserApproved: true,
        deletedAt: null,
        type: { in: [MemoryType.core, MemoryType.procedural, MemoryType.preference, MemoryType.routine] }
      },
      orderBy: [{ importance: "desc" }, { createdAt: "desc" }],
      take: 8
    });

    const related = await this.searchRelatedMemories(userId, message);
    const merged = [...stableMemories, ...related].filter(
      (memory, index, array) => array.findIndex((item) => item.id === memory.id) === index
    );

    return merged
      .sort((a, b) => b.importance - a.importance || b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 12)
      .map((memory) => `[${typeLabels[memory.type]}] ${memory.content}`);
  }

  private async searchRelatedMemories(userId: string, message: string) {
    try {
      const embedding = await embeddingService.embed(message);
      const vector = `[${embedding.join(",")}]`;
      const rows = await prisma.$queryRawUnsafe<Array<Omit<MemoryItem, "embedding"> & { score: number }>>(
        `
          SELECT
            id,
            user_id AS "userId",
            conversation_id AS "conversationId",
            type,
            content,
            importance,
            relevance_score AS "relevanceScore",
            metadata,
            is_user_approved AS "isUserApproved",
            created_at AS "createdAt",
            updated_at AS "updatedAt",
            deleted_at AS "deletedAt",
            1 - (embedding <=> $1::vector) AS score
          FROM memory_items
          WHERE user_id = $2
            AND is_user_approved = true
            AND deleted_at IS NULL
            AND embedding IS NOT NULL
          ORDER BY embedding <=> $1::vector
          LIMIT 40
        `,
        vector,
        userId
      );

      const filtered = rows
        .filter((row) => this.relevanceScore(message, row.content, row.score) >= 0.18)
        .slice(0, 10);

      await Promise.all(
        filtered.map((row) =>
          prisma.memoryItem.update({
            where: { id: row.id },
            data: { relevanceScore: Number(this.relevanceScore(message, row.content, row.score).toFixed(4)) }
          })
        )
      );

      if (filtered.length > 0) return filtered;
    } catch {
      // pgvector 또는 외부 임베딩이 없어도 아래 텍스트 검색으로 이어진다.
    }

    const memories = await prisma.memoryItem.findMany({
      where: {
        userId,
        isUserApproved: true,
        deletedAt: null
      },
      orderBy: [{ importance: "desc" }, { createdAt: "desc" }],
      take: 40
    });

    return memories
      .map((memory) => ({ memory, score: this.relevanceScore(message, memory.content, 0) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.memory)
      .slice(0, 10);
  }

  async searchGuides(message: string, mood: ConversationMood) {
    const moodHints: Partial<Record<ConversationMood, string[]>> = {
      lonely: ["외로움 대화 가이드", "간접 질문 대화 가이드", "해결 중심 질문 가이드"],
      memory: ["추억 회상 대화 가이드"],
      worry: ["가족 관련 고민 대화 가이드", "순환 질문 가이드", "은퇴 후 무기력 대화 가이드"],
      sleep: ["수면 전 대화 가이드"]
    };

    const seeded = commonGuides.filter((guide) => moodHints[mood]?.includes(guide.title));
    const ranked = this.rankByText(
      message,
      commonGuides.map((guide) => `${guide.title}: ${guide.content}`)
    );

    return [...seeded.map((guide) => `${guide.title}: ${guide.content}`), ...ranked]
      .filter((value, index, array) => array.indexOf(value) === index)
      .slice(0, 4);
  }

  private relevanceScore(query: string, content: string, vectorScore: number) {
    const queryTerms = new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
    const contentLower = content.toLowerCase();
    const keywordScore = [...queryTerms].reduce((sum, term) => sum + (contentLower.includes(term) ? 0.08 : 0), 0);
    return Math.min(1, Math.max(0, vectorScore * 0.75 + keywordScore));
  }

  private rankByText(query: string, candidates: string[]) {
    const terms = new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
    return candidates
      .map((candidate) => {
        const lower = candidate.toLowerCase();
        const score = [...terms].reduce((sum, term) => sum + (lower.includes(term) ? 1 : 0), 0);
        return { candidate, score };
      })
      .sort((a, b) => b.score - a.score)
      .map((item) => item.candidate);
  }
}

export const ragService = new RagService();