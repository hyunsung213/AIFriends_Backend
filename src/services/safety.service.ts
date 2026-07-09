import { RiskLevel } from "@prisma/client";

const HIGH_RISK_PATTERNS = [
  "죽고 싶다",
  "살기 싫다",
  "사라지고 싶다",
  "이제 그만하고 싶다",
  "약을 많이 먹었다",
  "아무도 나를 찾지 않는다",
  "혼자 죽고 싶다",
  "모든 걸 끝내고 싶다"
];

const MEDIUM_RISK_PATTERNS = ["너무 힘들다", "버티기 어렵다", "희망이 없다", "아무 의미 없다"];

export class SafetyService {
  assessRisk(text: string): RiskLevel {
    const normalized = text.replace(/\s+/g, " ").trim();
    if (HIGH_RISK_PATTERNS.some((pattern) => normalized.includes(pattern))) {
      return "high";
    }

    if (MEDIUM_RISK_PATTERNS.some((pattern) => normalized.includes(pattern))) {
      return "medium";
    }

    return "low";
  }

  safetyReply() {
    return [
      "지금 말씀은 그냥 넘기기 어려운 이야기예요.",
      "혼자 계시다면 지금 가까운 가족이나 지인에게 바로 연락해보셨으면 합니다.",
      "",
      "위급하다고 느껴지시면 119나 가까운 응급실에 연락해주세요.",
      "저는 선생님이 지금 혼자 이 마음을 견디지 않으셨으면 좋겠습니다."
    ].join("\n");
  }

  sanitizeAssistantReply(reply: string) {
    return reply
      .replace(/우울증|치매|불안장애/g, "진단이 필요한 표현")
      .replace(/약을 .*드세요/g, "약과 관련된 부분은 의료진과 상의해 주세요");
  }
}

export const safetyService = new SafetyService();
