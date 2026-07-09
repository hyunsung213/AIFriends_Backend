# Senior AI Companion Backend

60대 이상 사용자를 위한 AI 말벗·마음정리 서비스 MVP 백엔드입니다.

## Stack

- Node.js + Express + TypeScript
- PostgreSQL + Prisma ORM
- JWT access/refresh token 인증
- bcrypt 비밀번호 해싱
- pgvector 기반 RAG 검색, pgvector 미설정 시 텍스트 fallback
- Gemini API 기반 외부 LLM/Embedding 연동 구조
- Zod validation, Helmet, CORS, rate limit, Pino logging

## Quick Start

```bash
npm install
cp .env.example .env
npm run prisma:generate
npm run prisma:migrate
npm run dev
```

PostgreSQL에는 pgvector 확장이 필요합니다.

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

## Supabase Connection

`.env` is configured for the Supabase Supavisor transaction pooler:

```env
DATABASE_URL="postgresql://postgres.igfndefsnoundzlbkpcc:[YOUR-PASSWORD]@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres.igfndefsnoundzlbkpcc:[YOUR-PASSWORD]@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres"
```

Replace `[YOUR-PASSWORD]` with the Supabase database password. If the password contains symbols such as `@`, `#`, `/`, `?`, or `&`, URL-encode it before running Prisma commands.

## API

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/users/me`
- `PATCH /api/users/me`
- `POST /api/onboarding`
- `POST /api/conversations`
- `POST /api/conversations/:conversationId/messages`
- `POST /api/conversations/:conversationId/audio`
- `POST /api/conversations/:conversationId/end`
- `POST /api/memories/approve`
- `GET /api/memories`
- `DELETE /api/memories/:memoryId`
- `GET /api/reports/weekly`
- `POST /api/reports/weekly/generate`

## Privacy/Safety Notes

- 장기 기억은 `memorySaveConsent = true`이고 사용자가 승인한 항목만 저장합니다.
- RAG 검색은 `isUserApproved = true` 및 삭제되지 않은 기억만 사용합니다.
- 위험 발언은 룰 기반으로 먼저 감지하고, 고위험이면 일반 LLM 응답 대신 안전 응답 템플릿을 반환합니다.
- 리포트는 진단 표현을 피하고 `관찰된 대화 경향` 중심으로 생성합니다.
- 보호자 자동 연락, 자동 신고, 관리자 기능은 MVP에서 제외했습니다.

## LLM Integration

`GEMINI_API_KEY`가 있으면 Gemini API를 호출합니다. 일반 대화와 기억 후보 생성은 `GEMINI_FAST_MODEL`(기본 `gemini-3.5-flash`)을 사용하고, 대화 요약과 주간 리포트처럼 품질이 중요한 작업은 `GEMINI_QUALITY_MODEL`(기본 `gemini-3.1-pro`)을 사용합니다.

RAG용 임베딩은 `GEMINI_EMBEDDING_MODEL`(기본 `gemini-embedding-2`)을 사용합니다. 키가 없으면 개발용 fallback 응답과 fallback 임베딩으로 API 흐름을 확인할 수 있습니다.

## Voice Message API

`POST /api/conversations/:conversationId/audio` accepts `multipart/form-data` with one file field named `audio`.

```ts
const formData = new FormData();
formData.append("audio", audioBlob, "voice.webm");

await fetch(`${API_BASE_URL}/api/conversations/${conversationId}/audio`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${accessToken}`
  },
  body: formData
});
```

Do not set `Content-Type` manually for this request; the browser must add the multipart boundary. The backend transcribes the audio with Gemini, then sends the transcript through the same AI companion flow as text messages. The response includes `transcript`, `reply`, `riskLevel`, and `usedMemories`.
## Demo Persona

Run the demo seed whenever you need a ready-to-test user with long-term memories, summarized conversations, emotion logs, and a weekly report:

```bash
npm run seed:demo
```

Login credentials:

```txt
email: demo.youngja@example.com
password: Demo1234!
```

Persona summary:

- Name: 김영자, born in 1952
- Preferred call: 선생님
- Voice/tone preference: short, warm, polite Korean
- Core memory: calm, affectionate, familiar with Buddhist practice
- Semantic memory: daughter 민지 lives in Incheon; worked at a dress shop in Seoul when young
- Procedural memory: feels lonelier after 9 PM; warm barley tea and a short walk help
- Episodic memory: recently argued with a friend at the senior center; recently texted her daughter and felt relieved

Suggested demo text:

```txt
오늘도 밤이 되니까 집이 조용해서 너무 허전하고 딸 생각이 나요.
```

Expected behavior:

- The response naturally mentions night loneliness, daughter 민지, warm tea/walk, or the user's preferred polite style.
- `usedMemories` should include `[핵심 기억]`, `[의미 기억]`, `[절차적 기억]`, and/or `[일화적 기억]` entries.
- `/api/reports/weekly` already returns a sample weekly report for this user.