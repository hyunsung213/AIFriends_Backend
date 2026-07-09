import { MemoryType } from "@prisma/client";
import { z } from "zod";

export const approveMemoriesSchema = z.object({
  body: z.object({
    conversationId: z.string().uuid().optional(),
    items: z
      .array(
        z.object({
          content: z.string().min(1).max(1000),
          type: z.nativeEnum(MemoryType),
          importance: z.number().int().min(1).max(5).optional()
        })
      )
      .min(1)
  })
});

export const memoryParamsSchema = z.object({
  params: z.object({
    memoryId: z.string().uuid()
  })
});
