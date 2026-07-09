import { Router } from "express";
import { login, logout, refresh, register } from "../controllers/auth.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validation.middleware";
import { loginSchema, logoutSchema, refreshSchema, registerSchema } from "../schemas/auth.schema";
import { asyncHandler } from "../utils/async-handler";

export const authRouter = Router();

authRouter.post("/register", validate(registerSchema), asyncHandler(register));
authRouter.post("/login", validate(loginSchema), asyncHandler(login));
authRouter.post("/refresh", validate(refreshSchema), asyncHandler(refresh));
authRouter.post("/logout", requireAuth, validate(logoutSchema), asyncHandler(logout));
