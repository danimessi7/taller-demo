-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AiSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "model" TEXT,
    "temperature" REAL NOT NULL DEFAULT 0.4,
    "assistantName" TEXT NOT NULL DEFAULT 'Asistente',
    "tone" TEXT NOT NULL DEFAULT 'Cercano y profesional, tuteando al cliente',
    "systemPrompt" TEXT NOT NULL DEFAULT '',
    "instructions" TEXT NOT NULL DEFAULT '',
    "knowledge" TEXT NOT NULL DEFAULT '',
    "outOfHoursMessage" TEXT NOT NULL DEFAULT '',
    "simultaneousCapacity" INTEGER NOT NULL DEFAULT 2,
    "replyDelaySeconds" INTEGER NOT NULL DEFAULT 8,
    "testNumbers" TEXT NOT NULL DEFAULT '',
    "readyNoticeEnabled" BOOLEAN NOT NULL DEFAULT false,
    "readyNoticeTemplate" TEXT NOT NULL DEFAULT '',
    "reminderEnabled" BOOLEAN NOT NULL DEFAULT false,
    "reminderTemplate" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_AiSettings" ("assistantName", "enabled", "id", "instructions", "knowledge", "model", "outOfHoursMessage", "readyNoticeEnabled", "readyNoticeTemplate", "reminderEnabled", "reminderTemplate", "replyDelaySeconds", "simultaneousCapacity", "systemPrompt", "temperature", "tone", "updatedAt") SELECT "assistantName", "enabled", "id", "instructions", "knowledge", "model", "outOfHoursMessage", "readyNoticeEnabled", "readyNoticeTemplate", "reminderEnabled", "reminderTemplate", "replyDelaySeconds", "simultaneousCapacity", "systemPrompt", "temperature", "tone", "updatedAt" FROM "AiSettings";
DROP TABLE "AiSettings";
ALTER TABLE "new_AiSettings" RENAME TO "AiSettings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
