-- Messaging, interview reminders, regional recruiters, career page sections (additive, idempotent).
-- Apply in the Neon SQL editor (or `prisma db execute --file`) BEFORE deploying the code that uses it.
-- Never `migrate deploy` / `db push` against production. Safe to run more than once.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "messageDigestMinutes" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "UserOrgRole" ADD COLUMN IF NOT EXISTS "regions" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Interview" ADD COLUMN IF NOT EXISTS "reminderDayBeforeSentAt" TIMESTAMP(3);
ALTER TABLE "Interview" ADD COLUMN IF NOT EXISTS "reminderHourBeforeSentAt" TIMESTAMP(3);
ALTER TABLE "CareerPage" ADD COLUMN IF NOT EXISTS "sections" JSONB;

CREATE TABLE IF NOT EXISTS "Conversation" (
  "id" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "candidateUserId" TEXT NOT NULL,
  "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Conversation_applicationId_key" ON "Conversation"("applicationId");
CREATE INDEX IF NOT EXISTS "Conversation_orgId_lastMessageAt_idx" ON "Conversation"("orgId", "lastMessageAt");
CREATE INDEX IF NOT EXISTS "Conversation_candidateUserId_lastMessageAt_idx" ON "Conversation"("candidateUserId", "lastMessageAt");

CREATE TABLE IF NOT EXISTS "Message" (
  "id" TEXT NOT NULL,
  "conversationId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'TEXT',
  "interviewId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Message_conversationId_createdAt_idx" ON "Message"("conversationId", "createdAt");

CREATE TABLE IF NOT EXISTS "ConversationRead" (
  "conversationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "lastReadAt" TIMESTAMP(3),
  "lastEmailedAt" TIMESTAMP(3),
  CONSTRAINT "ConversationRead_pkey" PRIMARY KEY ("conversationId", "userId")
);
CREATE INDEX IF NOT EXISTS "ConversationRead_userId_idx" ON "ConversationRead"("userId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Conversation_applicationId_fkey') THEN
    ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_applicationId_fkey"
      FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Message_conversationId_fkey') THEN
    ALTER TABLE "Message" ADD CONSTRAINT "Message_conversationId_fkey"
      FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ConversationRead_conversationId_fkey') THEN
    ALTER TABLE "ConversationRead" ADD CONSTRAINT "ConversationRead_conversationId_fkey"
      FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
