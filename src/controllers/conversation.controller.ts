import { MessageModality } from "@prisma/client";
import { Request, Response } from "express";
import { AppError } from "../middlewares/error.middleware";
import { conversationService } from "../services/conversation.service";
import { sttService } from "../services/stt.service";

export async function createConversation(req: Request, res: Response) {
  const conversation = await conversationService.create(req.user!.id, req.body.mood);
  res.status(201).json({
    conversationId: conversation.id,
    mood: conversation.mood,
    status: conversation.status
  });
}

export async function sendConversationMessage(req: Request, res: Response) {
  const result = await conversationService.sendMessage(
    req.user!.id,
    req.params.conversationId,
    req.body.message
  );
  res.json(result);
}

export async function sendConversationAudioMessage(req: Request, res: Response) {
  if (!req.file) {
    throw new AppError(400, "audio 파일이 필요합니다.");
  }

  const transcript = await sttService.transcribeAudio(req.file.buffer, req.file.mimetype);
  const durationMs = req.body.durationMs ? Number(req.body.durationMs) : undefined;
  const result = await conversationService.sendMessage(
    req.user!.id,
    req.params.conversationId,
    transcript,
    {
      modality: MessageModality.audio,
      audio: {
        mimeType: req.file.mimetype,
        byteSize: req.file.size,
        durationMs: Number.isFinite(durationMs) ? durationMs : undefined
      }
    }
  );

  res.json({
    transcript,
    ...result
  });
}

export async function endConversation(req: Request, res: Response) {
  const result = await conversationService.end(req.user!.id, req.params.conversationId);
  res.json(result);
}