import { Router } from "express";
import {
  createConversation,
  endConversation,
  sendConversationAudioMessage,
  sendConversationMessage
} from "../controllers/conversation.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { audioUpload } from "../middlewares/audio-upload.middleware";
import { validate } from "../middlewares/validation.middleware";
import {
  conversationParamsSchema,
  createConversationSchema,
  sendMessageSchema
} from "../schemas/conversation.schema";
import { asyncHandler } from "../utils/async-handler";

export const conversationRouter = Router();

conversationRouter.use(requireAuth);
conversationRouter.post("/", validate(createConversationSchema), asyncHandler(createConversation));
conversationRouter.post(
  "/:conversationId/messages",
  validate(sendMessageSchema),
  asyncHandler(sendConversationMessage)
);
conversationRouter.post(
  "/:conversationId/audio",
  validate(conversationParamsSchema),
  audioUpload.single("audio"),
  asyncHandler(sendConversationAudioMessage)
);
conversationRouter.post(
  "/:conversationId/end",
  validate(conversationParamsSchema),
  asyncHandler(endConversation)
);