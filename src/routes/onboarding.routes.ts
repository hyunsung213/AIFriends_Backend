import { Router } from "express";
import { saveOnboarding } from "../controllers/user.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validation.middleware";
import { onboardingSchema } from "../schemas/user.schema";
import { asyncHandler } from "../utils/async-handler";

export const onboardingRouter = Router();

onboardingRouter.post("/", requireAuth, validate(onboardingSchema), asyncHandler(saveOnboarding));
