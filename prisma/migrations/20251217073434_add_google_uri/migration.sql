/*
  Warnings:

  - You are about to drop the column `publicUrl` on the `Project` table. All the data in the column will be lost.

*/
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
    "instructions" TEXT
);
INSERT INTO "new_Project" ("createdAt", "error", "id", "instructions", "localPath", "originalFilename", "productDescription", "status", "style", "timeline", "transcription", "updatedAt", "userGoal") SELECT "createdAt", "error", "id", "instructions", "localPath", "originalFilename", "productDescription", "status", "style", "timeline", "transcription", "updatedAt", "userGoal" FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
