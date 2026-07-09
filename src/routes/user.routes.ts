import { Router } from "express";
import { getMe, updateMe } from "../controllers/user.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validation.middleware";
import { updateMeSchema } from "../schemas/user.schema";
import { asyncHandler } from "../utils/async-handler";

export const userRouter = Router();

userRouter.use(requireAuth);
userRouter.get("/me", asyncHandler(getMe));
userRouter.patch("/me", validate(updateMeSchema), asyncHandler(updateMe));
