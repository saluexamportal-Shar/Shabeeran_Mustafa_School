BEGIN;

-- CreateEnum
CREATE TYPE "ExamRosterSource" AS ENUM ('register', 'students');

-- CreateTable
CREATE TABLE "ExamSitting" (
    "id" SERIAL NOT NULL,
    "timetableId" UUID NOT NULL,
    "scheduleVersion" INTEGER NOT NULL DEFAULT 1,
    "examName" TEXT NOT NULL,
    "paper" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "startTime" TEXT NOT NULL,
    "venue" TEXT NOT NULL,
    "className" TEXT NOT NULL,
    "sectionName" TEXT NOT NULL,
    "source" "ExamRosterSource" NOT NULL,
    "invigilatorId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamSitting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamCandidate" (
    "id" SERIAL NOT NULL,
    "sittingId" INTEGER NOT NULL,
    "registerEntryId" INTEGER,
    "studentId" INTEGER,
    "seatNumber" INTEGER NOT NULL,
    "studentName" TEXT NOT NULL,
    "fatherName" TEXT,
    "studentCode" TEXT NOT NULL,
    "rollNumber" TEXT,
    "token" UUID NOT NULL,
    "attendedAt" TIMESTAMP(3),
    "markedById" INTEGER,

    CONSTRAINT "ExamCandidate_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ExamCandidate_single_source" CHECK (num_nonnulls("registerEntryId", "studentId") = 1),
    CONSTRAINT "ExamCandidate_scan" CHECK (("attendedAt" IS NULL) = ("markedById" IS NULL))
);

-- CreateIndex
CREATE INDEX "ExamSitting_invigilatorId_date_idx" ON "ExamSitting"("invigilatorId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ExamSitting_date_startTime_examName_paper_className_section_key" ON "ExamSitting"("date", "startTime", "examName", "paper", "className", "sectionName", "source");

-- CreateIndex
CREATE UNIQUE INDEX "ExamSitting_timetableId_date_startTime_key" ON "ExamSitting"("timetableId", "date", "startTime");

-- CreateIndex
CREATE UNIQUE INDEX "ExamCandidate_sittingId_token_key" ON "ExamCandidate"("sittingId", "token");

-- CreateIndex
CREATE UNIQUE INDEX "ExamCandidate_sittingId_seatNumber_key" ON "ExamCandidate"("sittingId", "seatNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ExamCandidate_sittingId_registerEntryId_key" ON "ExamCandidate"("sittingId", "registerEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamCandidate_sittingId_studentId_key" ON "ExamCandidate"("sittingId", "studentId");

-- AddForeignKey
ALTER TABLE "ExamSitting" ADD CONSTRAINT "ExamSitting_invigilatorId_fkey" FOREIGN KEY ("invigilatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamCandidate" ADD CONSTRAINT "ExamCandidate_sittingId_fkey" FOREIGN KEY ("sittingId") REFERENCES "ExamSitting"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamCandidate" ADD CONSTRAINT "ExamCandidate_registerEntryId_fkey" FOREIGN KEY ("registerEntryId") REFERENCES "GeneralRegisterEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamCandidate" ADD CONSTRAINT "ExamCandidate_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamCandidate" ADD CONSTRAINT "ExamCandidate_markedById_fkey" FOREIGN KEY ("markedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
