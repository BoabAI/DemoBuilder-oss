-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "error" TEXT,
    "originalFilename" TEXT NOT NULL,
    "localPath" TEXT NOT NULL,
    "publicUrl" TEXT,
    "transcription" TEXT,
    "productDescription" TEXT NOT NULL,
    "userGoal" TEXT NOT NULL,
    "style" TEXT NOT NULL,
    "timeline" TEXT NOT NULL,
    "instructions" TEXT
);
