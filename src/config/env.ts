import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(5000),
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1).optional(),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  ACCESS_TOKEN_EXPIRES_IN: z.string().default("1h"),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default("14d"),
  FRONTEND_URL: z.string().url().default("http://localhost:3000").transform((url) => url.replace(/\/+$/, "")),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_API_BASE_URL: z.string().url().default("https://generativelanguage.googleapis.com/v1beta"),
  GEMINI_FAST_MODEL: z.string().default("gemini-3.5-flash"),
  GEMINI_QUALITY_MODEL: z.string().default("gemini-3.1-pro"),
  GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-2"),
  GEMINI_EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(768),
  LLM_API_KEY: z.string().optional()
});

export const env = envSchema.parse(process.env);