-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "error" TEXT,
    "originalFilename" TEXT NOT NULL,
    "localPath" TEXT NOT NULL,
    "googleFileUri" TEXT,
    "transcription" TEXT,
    "geminiAnalysis" TEXT,
    "productDescription" TEXT NOT NULL,
    "userGoal" TEXT NOT NULL,
    "style" TEXT NOT NULL,
    "timeline" TEXT NOT NULL,
    "instructions" TEXT,
    "voiceId" TEXT
);
INSERT INTO "new_Project" ("createdAt", "error", "geminiAnalysis", "googleFileUri", "id", "instructions", "localPath", "originalFilename", "productDescription", "status", "style", "timeline", "transcription", "updatedAt", "userGoal", "voiceId") SELECT "createdAt", "error", "geminiAnalysis", "googleFileUri", "id", "instructions", "localPath", "originalFilename", "productDescription", "status", "style", "timeline", "transcription", "updatedAt", "userGoal", "voiceId" FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
