import { prisma } from "../config/database";

type VoiceAnalysisInput = {
  userId: string;
  conversationId: string;
  messageId?: string;
  transcript: string;
  mimeType: string;
  byteSize: number;
  durationMs?: number;
};

export class VoiceAnalysisService {
  async record(input: VoiceAnalysisInput) {
    const metrics = this.estimateMetrics(input.transcript, input.durationMs);

    return prisma.voiceAnalysis.create({
      data: {
        userId: input.userId,
        conversationId: input.conversationId,
        messageId: input.messageId,
        transcript: input.transcript,
        mimeType: input.mimeType,
        byteSize: input.byteSize,
        durationMs: input.durationMs,
        speechRate: metrics.speechRate,
        pauseCount: metrics.pauseCount,
        avgPauseMs: metrics.avgPauseMs,
        rawFeatures: {
          ...metrics,
          note: "진단이 아닌 대화 품질 및 추세 관찰용 음성 메타데이터입니다."
        }
      }
    });
  }

  private estimateMetrics(transcript: string, durationMs?: number) {
    const tokens = transcript.match(/[\p{L}\p{N}]+/gu) ?? [];
    const sentenceBreaks = transcript.match(/[,.!?。！？…]|\s{2,}/g) ?? [];
    const pauseWords = transcript.match(/음+|어+|아+|그+|저+/g) ?? [];
    const pauseCount = sentenceBreaks.length + pauseWords.length;
    const durationMinutes = durationMs && durationMs > 0 ? durationMs / 60000 : undefined;
    const speechRate = durationMinutes ? Number((tokens.length / durationMinutes).toFixed(2)) : undefined;
    const avgPauseMs = durationMs && pauseCount > 0 ? Number((durationMs / pauseCount).toFixed(2)) : undefined;

    return {
      tokenCount: tokens.length,
      pauseCount,
      speechRate,
      avgPauseMs,
      estimatedFromTranscriptOnly: !durationMs
    };
  }
}

export const voiceAnalysisService = new VoiceAnalysisService();