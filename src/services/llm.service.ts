import { env } from "../config/env";
import { AppError } from "../middlewares/error.middleware";
import { safetyService } from "./safety.service";

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type ConversationSummary = {
  todayMind: string;
  topics: string[];
  suggestedAction: string;
};

type GeminiInteractionResponse = {
  output_text?: string;
  error?: { message?: string };
  [key: string]: unknown;
};

export class LlmService {
  async generateReply(prompt: string) {
    const reply = await this.chat(
      [
        { role: "system", content: "응답은 한국어로 짧고 따뜻하게 작성한다." },
        { role: "user", content: prompt }
      ],
      { model: env.GEMINI_FAST_MODEL, thinkingLevel: "low" }
    );

    return safetyService.sanitizeAssistantReply(reply);
  }

  async summarizeConversation(messages: Array<{ role: string; content: string }>): Promise<ConversationSummary> {
    const prompt = [
      "다음 대화를 진단 없이 마음 정리 요약으로 정리해줘.",
      "JSON 형식으로만 답하고 키는 todayMind, topics, suggestedAction을 사용해줘.",
      JSON.stringify(messages)
    ].join("\n\n");

    const raw = await this.chat([{ role: "user", content: prompt }], {
      model: env.GEMINI_QUALITY_MODEL,
      fallbackModel: env.GEMINI_FAST_MODEL,
      responseMimeType: "application/json",
      thinkingLevel: "high"
    });

    return this.parseJson(raw, {
      todayMind: "오늘 대화에서 마음의 흐름을 차분히 나누었습니다.",
      topics: ["일상", "마음"],
      suggestedAction: "내일도 짧게 안부를 적어보기"
    });
  }

  async createMemoryCandidates(messages: Array<{ role: string; content: string }>) {
    const prompt = [
      "사용자가 명시적으로 장기 기억 저장에 동의할 때만 저장할 수 있는 기억 후보를 뽑아줘.",
      "민감한 내용은 조심스럽게 일반화해줘.",
      "JSON 배열로 답하고 각 항목은 content, type, importance 키를 가져야 해.",
      "type은 core, semantic, procedural, episodic 중 하나로 분류해.",
      "core는 정체성/가치관/기본 아이덴티티, semantic은 가족/거주지/건강 사실, procedural은 생활 루틴/말투/대화 취향, episodic은 특정 날짜나 사건과 감정 반응이야.",
      "장기적으로 쓸모 없는 일회성 잡담은 제외해.",
      JSON.stringify(messages)
    ].join("\n\n");

    const raw = await this.chat([{ role: "user", content: prompt }], {
      model: env.GEMINI_FAST_MODEL,
      responseMimeType: "application/json",
      thinkingLevel: "low"
    });

    return this.parseJson<Array<{ content: string; type: string; importance?: number }>>(raw, []);
  }

  async generateWeeklyReport(input: {
    summaries: unknown[];
    emotionCounts: Record<string, number>;
    topics: string[];
  }) {
    const prompt = [
      "최근 7일 대화를 바탕으로 주간 마음 리포트를 작성해줘.",
      "의료/심리 진단처럼 쓰지 말고 '관찰된 대화 경향'이라는 표현을 사용해줘.",
      "JSON 형식으로 summary, emotions, frequentTopics, positiveSignals, suggestions 키를 포함해줘.",
      JSON.stringify(input)
    ].join("\n\n");

    const raw = await this.chat([{ role: "user", content: prompt }], {
      model: env.GEMINI_QUALITY_MODEL,
      fallbackModel: env.GEMINI_FAST_MODEL,
      responseMimeType: "application/json",
      thinkingLevel: "high"
    });

    return this.parseJson(raw, {
      summary: "이번 주 관찰된 대화 경향은 일상과 마음 상태를 차분히 나누는 흐름이었습니다.",
      emotions: Object.entries(input.emotionCounts).map(([name, count]) => ({ name, percentage: count })),
      frequentTopics: input.topics.slice(0, 5),
      positiveSignals: ["대화를 통해 마음을 표현하려는 시도가 있었습니다."],
      suggestions: ["하루 한 번 짧은 안부 남기기", "잠들기 전 5분 마음 정리하기"]
    });
  }

  private async chat(
    messages: ChatMessage[],
    options: {
      model: string;
      fallbackModel?: string;
      responseMimeType?: "application/json";
      thinkingLevel?: "low" | "medium" | "high";
    }
  ): Promise<string> {
    const apiKey = env.GEMINI_API_KEY ?? env.LLM_API_KEY;
    const fallbackPrompt = messages[messages.length - 1]?.content ?? "";
    if (!apiKey) {
      return this.fallback(fallbackPrompt);
    }

    const systemInstruction = messages
      .filter((message) => message.role === "system")
      .map((message) => message.content)
      .join("\n");
    const input = messages
      .filter((message) => message.role !== "system")
      .map((message) => `${message.role}: ${message.content}`)
      .join("\n\n");

    const response = await fetch(`${env.GEMINI_API_BASE_URL}/interactions`, {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: options.model,
        input,
        ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
        generation_config: {
          temperature: options.responseMimeType ? 0.2 : 0.4
        }
      })
    });

    const data = (await response.json().catch(() => ({}))) as GeminiInteractionResponse;
    if (!response.ok) {
      if (options.fallbackModel && options.fallbackModel !== options.model) {
        return this.chat(messages, {
          ...options,
          model: options.fallbackModel,
          fallbackModel: undefined
        });
      }

      throw new AppError(
        502,
        `Gemini API failed: ${response.status} ${data.error?.message ?? ""}`.trim(),
        {
          provider: "gemini",
          model: options.model,
          status: response.status
        }
      );
    }

    return data.output_text ?? this.extractInteractionText(data) ?? this.fallback(fallbackPrompt);
  }

  private extractInteractionText(value: unknown): string | undefined {
    if (!value || typeof value !== "object") return undefined;

    const steps = (value as { steps?: unknown }).steps;
    if (!Array.isArray(steps)) return undefined;

    const texts = steps.flatMap((step) => {
      if (!step || typeof step !== "object") return [];
      const record = step as { type?: unknown; content?: unknown };
      if (record.type !== "model_output" || !Array.isArray(record.content)) return [];

      return record.content.flatMap((part) => {
        if (!part || typeof part !== "object") return [];
        const text = (part as { text?: unknown; type?: unknown }).text;
        return typeof text === "string" && text.trim().length > 0 ? [text] : [];
      });
    });

    return texts.length > 0 ? texts.join("\n").trim() : undefined;
  }

  private fallback(prompt: string) {
    if (prompt.includes("JSON 배열")) {
      return "[]";
    }

    if (prompt.includes("todayMind")) {
      return JSON.stringify({
        todayMind: "오늘은 마음속 이야기를 차분히 꺼내 본 시간이었습니다.",
        topics: ["마음", "일상"],
        suggestedAction: "오늘 느낀 감정을 한 줄로 적어보기"
      });
    }

    if (prompt.includes("주간 마음 리포트")) {
      return JSON.stringify({
        summary: "이번 주 관찰된 대화 경향은 마음을 표현하고 일상을 돌아보는 흐름이었습니다.",
        emotions: [{ name: "평온함", percentage: 50 }],
        frequentTopics: ["일상"],
        positiveSignals: ["대화를 이어가려는 표현이 있었습니다."],
        suggestions: ["가벼운 산책 10분 해보기", "가족이나 지인에게 짧은 안부 전하기"]
      });
    }

    return "그 마음이 느껴지셨군요. 천천히 말씀해주셔도 괜찮습니다. 오늘은 그 마음이 어느 때에 가장 크게 느껴지셨을까요?";
  }

  private parseJson<T>(raw: string, fallback: T): T {
    try {
      const start = raw.indexOf("{");
      const arrayStart = raw.indexOf("[");
      const jsonStart =
        arrayStart !== -1 && (arrayStart < start || start === -1) ? arrayStart : start;
      const jsonEnd = raw.lastIndexOf(raw[jsonStart] === "[" ? "]" : "}");
      if (jsonStart === -1 || jsonEnd === -1) return fallback;
      return JSON.parse(raw.slice(jsonStart, jsonEnd + 1)) as T;
    } catch {
      return fallback;
    }
  }
}

export const llmService = new LlmService();