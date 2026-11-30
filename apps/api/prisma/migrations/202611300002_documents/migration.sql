CREATE TYPE "DocumentCategory" AS ENUM ('IDENTITY', 'INSURANCE', 'BILL_INVOICE', 'BANK_STATEMENT', 'PROPERTY', 'RENTAL', 'VEHICLE', 'MEDICAL', 'EDUCATION', 'WARRANTY', 'TRAVEL', 'OTHER');

CREATE TABLE "Document" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "mimeType" VARCHAR(32) NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "sha256" CHAR(64) NOT NULL,
  "storageKey" CHAR(64) NOT NULL,
  "category" "DocumentCategory" NOT NULL DEFAULT 'OTHER',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Document_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Document_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Document_storageKey_key" ON "Document"("storageKey");
CREATE UNIQUE INDEX "Document_userId_sha256_key" ON "Document"("userId", "sha256");
CREATE INDEX "Document_userId_createdAt_idx" ON "Document"("userId", "createdAt");
