import { ReportType } from "@prisma/client";
import { prisma } from "../config/database";
import { AppError } from "../middlewares/error.middleware";
import { llmService } from "./llm.service";

export class ReportService {
  async latestWeekly(userId: string) {
    return prisma.report.findFirst({
      where: { userId, type: "weekly" },
      orderBy: { createdAt: "desc" }
    });
  }

  async generateWeekly(userId: string) {
    const profile = await prisma.userProfile.findUnique({ where: { userId } });
    if (!profile?.reportConsent) {
      throw new AppError(403, "리포트 생성 동의가 필요합니다.");
    }

    const periodEnd = new Date();
    const periodStart = new Date();
    periodStart.setDate(periodEnd.getDate() - 6);
    periodStart.setHours(0, 0, 0, 0);

    const conversations = await prisma.conversation.findMany({
      where: {
        userId,
        startedAt: { gte: periodStart, lte: periodEnd },
        status: { in: ["ended", "summarized"] }
      },
      include: { emotionLogs: true },
      orderBy: { startedAt: "asc" }
    });

    if (conversations.length < 3) {
      return {
        message: "아직 리포트를 만들기에는 대화가 조금 부족해요.",
        requiredConversations: 3,
        currentConversations: conversations.length
      };
    }

    const emotionCounts: Record<string, number> = {};
    const topicCounts: Record<string, number> = {};

    for (const conversation of conversations) {
      for (const log of conversation.emotionLogs) {
        emotionCounts[log.primaryEmotion] = (emotionCounts[log.primaryEmotion] ?? 0) + 1;
        for (const topic of log.topics) {
          topicCounts[topic] = (topicCounts[topic] ?? 0) + 1;
        }
      }
    }

    const frequentTopics = Object.entries(topicCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([topic]) => topic);

    const content = await llmService.generateWeeklyReport({
      summaries: conversations.map((conversation) => conversation.summary).filter(Boolean),
      emotionCounts,
      topics: frequentTopics
    });

    const report = await prisma.report.create({
      data: {
        userId,
        type: ReportType.weekly,
        periodStart,
        periodEnd,
        summary: content.summary,
        content
      }
    });

    return {
      period: {
        start: periodStart.toISOString().slice(0, 10),
        end: periodEnd.toISOString().slice(0, 10)
      },
      ...content,
      reportId: report.id
    };
  }
}

export const reportService = new ReportService();
