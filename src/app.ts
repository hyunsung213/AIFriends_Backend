import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { env } from "./config/env";
import { authRouter } from "./routes/auth.routes";
import { conversationRouter } from "./routes/conversation.routes";
import { memoryRouter } from "./routes/memory.routes";
import { onboardingRouter } from "./routes/onboarding.routes";
import { reportRouter } from "./routes/report.routes";
import { userRouter } from "./routes/user.routes";
import { logger } from "./utils/logger";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware";

export const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(
  rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false
  })
);
app.use(pinoHttp({ logger }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/users", userRouter);
app.use("/api/onboarding", onboardingRouter);
app.use("/api/conversations", conversationRouter);
app.use("/api/memories", memoryRouter);
app.use("/api/reports", reportRouter);

app.use(notFoundHandler);
app.use(errorHandler);
