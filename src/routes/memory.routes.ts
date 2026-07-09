import { Router } from "express";
import { approveMemories, deleteMemory, listMemories } from "../controllers/memory.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validation.middleware";
import { approveMemoriesSchema, memoryParamsSchema } from "../schemas/memory.schema";
import { asyncHandler } from "../utils/async-handler";

export const memoryRouter = Router();

memoryRouter.use(requireAuth);
memoryRouter.post("/approve", validate(approveMemoriesSchema), asyncHandler(approveMemories));
memoryRouter.get("/", asyncHandler(listMemories));
memoryRouter.delete("/:memoryId", validate(memoryParamsSchema), asyncHandler(deleteMemory));
