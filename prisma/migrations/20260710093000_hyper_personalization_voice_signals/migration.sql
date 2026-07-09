-- Extend memory taxonomy for hyper-personalized long-term memory.
ALTER TYPE "MemoryType" ADD VALUE IF NOT EXISTS 'core';
ALTER TYPE "MemoryType" ADD VALUE IF NOT EXISTS 'semantic';
ALTER TYPE "MemoryType" ADD VALUE IF NOT EXISTS 'procedural';
ALTER TYPE "MemoryType" ADD VALUE IF NOT EXISTS 'episodic';

-- Message modality and non-diagnostic observation scales.
CREATE TYPE "MessageModality" AS ENUM ('text', 'audio');
CREATE TYPE "SignalScale" AS ENUM ('phq9', 'gds', 'gad7', 'pss', 'voice_biomarker');

ALTER TABLE "conversation_messages"
  ADD COLUMN "modality" "MessageModality" NOT NULL DEFAULT 'text',
  ADD COLUMN "audio_metadata" JSONB;

ALTER TABLE "memory_items"
  ADD COLUMN "relevance_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "metadata" JSONB;

CREATE TABLE "voice_analyses" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "conversation_id" TEXT NOT NULL,
  "message_id" TEXT,
  "mime_type" TEXT NOT NULL,
  "byte_size" INTEGER NOT NULL,
  "duration_ms" INTEGER,
  "transcript" TEXT NOT NULL,
  "speech_rate" DOUBLE PRECISION,
  "pause_count" INTEGER,
  "avg_pause_ms" DOUBLE PRECISION,
  "raw_features" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "voice_analyses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "psychological_signals" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "conversation_id" TEXT NOT NULL,
  "message_id" TEXT,
  "scale" "SignalScale" NOT NULL,
  "item_key" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
  "evidence" TEXT NOT NULL,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "psychological_signals_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "conversation_messages_user_id_modality_created_at_idx" ON "conversation_messages"("user_id", "modality", "created_at");
CREATE INDEX "memory_items_user_id_type_is_user_approved_idx" ON "memory_items"("user_id", "type", "is_user_approved");
CREATE INDEX "voice_analyses_user_id_created_at_idx" ON "voice_analyses"("user_id", "created_at");
CREATE INDEX "voice_analyses_conversation_id_idx" ON "voice_analyses"("conversation_id");
CREATE INDEX "psychological_signals_user_id_scale_created_at_idx" ON "psychological_signals"("user_id", "scale", "created_at");
CREATE INDEX "psychological_signals_conversation_id_idx" ON "psychological_signals"("conversation_id");

ALTER TABLE "voice_analyses" ADD CONSTRAINT "voice_analyses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "voice_analyses" ADD CONSTRAINT "voice_analyses_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "voice_analyses" ADD CONSTRAINT "voice_analyses_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "conversation_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "psychological_signals" ADD CONSTRAINT "psychological_signals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "psychological_signals" ADD CONSTRAINT "psychological_signals_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "psychological_signals" ADD CONSTRAINT "psychological_signals_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "conversation_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;