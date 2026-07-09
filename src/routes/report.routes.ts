import { Router } from "express";
import { generateWeeklyReport, getWeeklyReport } from "../controllers/report.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { asyncHandler } from "../utils/async-handler";

export const reportRouter = Router();

reportRouter.use(requireAuth);
reportRouter.get("/weekly", asyncHandler(getWeeklyReport));
reportRouter.post("/weekly/generate", asyncHandler(generateWeeklyReport));
