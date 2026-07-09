import { ConversationMood } from "@prisma/client";
import { z } from "zod";

export const createConversationSchema = z.object({
  body: z.object({
    mood: z.nativeEnum(ConversationMood)
  })
});

export const conversationParamsSchema = z.object({
  params: z.object({
    conversationId: z.string().uuid()
  })
});

export const sendMessageSchema = z.object({
  params: z.object({
    conversationId: z.string().uuid()
  }),
  body: z.object({
    message: z.string().min(1).max(4000)
  })
});
