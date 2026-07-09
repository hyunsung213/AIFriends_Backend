import { execFile, ExecFileException } from "child_process";
import { randomUUID } from "crypto";
import { mkdir, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import ffmpegPath from "ffmpeg-static";
import { env } from "../config/env";
import { AppError } from "../middlewares/error.middleware";

type GeminiInteractionResponse = {
  output_text?: string;
  error?: { message?: string };
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
};

type PreparedAudio = {
  buffer: Buffer;
  mimeType: string;
};

const SUPPORTED_GEMINI_AUDIO_TYPES = new Set([
  "audio/wav",
  "audio/mp3",
  "audio/mpeg",
  "audio/aiff",
  "audio/aac",
  "audio/ogg",
  "audio/flac"
]);

export class SttService {
  async transcribeAudio(audioBuffer: Buffer, mimeType: string) {
    const apiKey = env.GEMINI_API_KEY ?? env.LLM_API_KEY;
    if (!apiKey) {
      throw new AppError(503, "음성 인식을 위한 GEMINI_API_KEY가 설정되어 있지 않습니다.");
    }

    const prepared = await this.prepareAudioForGemini(audioBuffer, mimeType);
    const response = await fetch(`${env.GEMINI_API_BASE_URL}/interactions`, {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: env.GEMINI_FAST_MODEL,
        input: [
          {
            type: "text",
            text: [
              "다음 오디오에서 사람이 말한 내용만 한국어 텍스트로 전사해줘.",
              "설명, 요약, 따옴표, 마크다운 없이 전사문만 답해줘.",
              "말소리로 판단되는 내용이 없으면 빈 문자열로 답해줘."
            ].join(" ")
          },
          {
            type: "audio",
            data: prepared.buffer.toString("base64"),
            mime_type: prepared.mimeType
          }
        ],
        generation_config: {
          temperature: 0,
          thinking_level: "low"
        }
      })
    });

    const data = (await response.json().catch(() => ({}))) as GeminiInteractionResponse;
    if (!response.ok) {
      throw new AppError(502, `Gemini STT failed: ${response.status} ${data.error?.message ?? ""}`.trim(), {
        mimeType: prepared.mimeType
      });
    }

    const transcript = this.cleanTranscript(data.output_text ?? this.extractInteractionText(data) ?? "");
    if (!transcript) {
      throw new AppError(400, "오디오에서 인식할 수 있는 음성을 찾지 못했습니다.");
    }

    return transcript;
  }

  private async prepareAudioForGemini(audioBuffer: Buffer, mimeType: string): Promise<PreparedAudio> {
    if (audioBuffer.length < 128) {
      throw new AppError(400, "오디오 파일이 비어 있거나 너무 짧습니다.");
    }

    const normalizedMimeType = this.normalizeMimeType(mimeType);
    if (SUPPORTED_GEMINI_AUDIO_TYPES.has(normalizedMimeType)) {
      return {
        buffer: audioBuffer,
        mimeType: normalizedMimeType === "audio/mpeg" ? "audio/mp3" : normalizedMimeType
      };
    }

    if (!normalizedMimeType.startsWith("audio/")) {
      throw new AppError(400, "audio 파일만 음성 인식할 수 있습니다.");
    }

    return {
      buffer: await this.convertToWav(audioBuffer, normalizedMimeType),
      mimeType: "audio/wav"
    };
  }

  private normalizeMimeType(mimeType: string) {
    const [baseType] = mimeType.toLowerCase().split(";");
    if (baseType === "audio/x-wav") return "audio/wav";
    if (baseType === "audio/wave") return "audio/wav";
    if (baseType === "audio/mpeg") return "audio/mpeg";
    return baseType.trim();
  }

  private async convertToWav(audioBuffer: Buffer, mimeType: string) {
    if (!ffmpegPath) {
      throw new AppError(500, "오디오 변환 도구(ffmpeg)를 찾을 수 없습니다.");
    }
    const ffmpegBinaryPath = ffmpegPath;

    const workDir = path.join(tmpdir(), `aifriends-audio-${randomUUID()}`);
    await mkdir(workDir, { recursive: true });

    const inputPath = path.join(workDir, `input${this.extensionForMimeType(mimeType)}`);
    const outputPath = path.join(workDir, "output.wav");

    try {
      await writeFile(inputPath, audioBuffer);
      await new Promise<void>((resolve, reject) => {
        execFile(
          ffmpegBinaryPath,
          ["-y", "-i", inputPath, "-ac", "1", "-ar", "16000", "-vn", "-f", "wav", outputPath],
          (error: ExecFileException | null, _stdout: string, stderr: string) => {
            if (error) {
              reject(new AppError(400, "오디오 파일을 STT 가능한 wav 형식으로 변환하지 못했습니다.", stderr));
              return;
            }
            resolve();
          }
        );
      });

      return await readFile(outputPath);
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  }

  private extensionForMimeType(mimeType: string) {
    if (mimeType.includes("webm")) return ".webm";
    if (mimeType.includes("mp4") || mimeType.includes("m4a")) return ".m4a";
    if (mimeType.includes("ogg")) return ".ogg";
    if (mimeType.includes("aac")) return ".aac";
    if (mimeType.includes("flac")) return ".flac";
    if (mimeType.includes("mpeg") || mimeType.includes("mp3")) return ".mp3";
    if (mimeType.includes("wav")) return ".wav";
    return ".audio";
  }

  private extractInteractionText(data: GeminiInteractionResponse) {
    const texts = data.steps?.flatMap((step) => {
      if (step.type !== "model_output" || !Array.isArray(step.content)) return [];
      return step.content.flatMap((part) =>
        typeof part.text === "string" && part.text.trim().length > 0 ? [part.text] : []
      );
    });

    return texts && texts.length > 0 ? texts.join("\n") : undefined;
  }

  private cleanTranscript(value: string) {
    return value
      .replace(/^```(?:text|txt)?/i, "")
      .replace(/```$/i, "")
      .replace(/^전사문\s*[:：]\s*/i, "")
      .replace(/^"|"$/g, "")
      .trim();
  }
}

export const sttService = new SttService();