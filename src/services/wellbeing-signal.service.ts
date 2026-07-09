import { SignalScale } from "@prisma/client";
import { prisma } from "../config/database";

type SignalInput = {
  userId: string;
  conversationId: string;
  messageId?: string;
  text: string;
  source?: "text" | "audio";
};

type SignalCandidate = {
  scale: SignalScale;
  itemKey: string;
  score: number;
  confidence: number;
  evidence: string;
};

export class WellbeingSignalService {
  async analyzeAndStore(input: SignalInput) {
    const signals = this.extractSignals(input.text);
    if (signals.length === 0) return [];

    return prisma.psychologicalSignal.createMany({
      data: signals.map((signal) => ({
        userId: input.userId,
        conversationId: input.conversationId,
        messageId: input.messageId,
        scale: signal.scale,
        itemKey: signal.itemKey,
        score: signal.score,
        confidence: signal.confidence,
        evidence: signal.evidence,
        metadata: {
          source: input.source ?? "text",
          note: "진단이 아닌 대화 기반 관찰 신호입니다. 전문 검사 점수로 사용하지 않습니다."
        }
      }))
    });
  }

  extractSignals(text: string): SignalCandidate[] {
    const normalized = text.replace(/\s+/g, " ").trim();
    const signals: SignalCandidate[] = [];

    this.addIfMatch(signals, normalized, /(잠이 안|자꾸 깨|불면|잠을 못|밤새)/, {
      scale: SignalScale.phq9,
      itemKey: "sleep",
      score: 2,
      confidence: 0.72
    });
    this.addIfMatch(signals, normalized, /(재미없|흥미가 없|만사가 귀찮|아무것도 하기 싫)/, {
      scale: SignalScale.phq9,
      itemKey: "interest",
      score: 2,
      confidence: 0.7
    });
    this.addIfMatch(signals, normalized, /(피곤|기운이 없|힘이 없|무기력)/, {
      scale: SignalScale.phq9,
      itemKey: "fatigue",
      score: 1,
      confidence: 0.62
    });
    this.addIfMatch(signals, normalized, /(외롭|혼자|고립|아무도.*없)/, {
      scale: SignalScale.gds,
      itemKey: "loneliness",
      score: 1,
      confidence: 0.72
    });
    this.addIfMatch(signals, normalized, /(절망|희망이 없|살기 싫|죽고 싶|끝내고 싶)/, {
      scale: SignalScale.phq9,
      itemKey: "self_harm_or_hopelessness",
      score: 3,
      confidence: 0.86
    });
    this.addIfMatch(signals, normalized, /(불안|초조|걱정이 많|가슴이 답답)/, {
      scale: SignalScale.gad7,
      itemKey: "anxiety",
      score: 1,
      confidence: 0.65
    });

    return signals;
  }

  private addIfMatch(
    signals: SignalCandidate[],
    text: string,
    pattern: RegExp,
    value: Omit<SignalCandidate, "evidence">
  ) {
    const match = text.match(pattern);
    if (!match) return;

    signals.push({
      ...value,
      evidence: text.slice(0, 300)
    });
  }
}

export const wellbeingSignalService = new WellbeingSignalService();