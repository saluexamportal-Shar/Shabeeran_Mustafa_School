CREATE TABLE "GeneralRegisterEntry" (
    "id" SERIAL NOT NULL,
    "grNumber" TEXT NOT NULL,
    "studentName" TEXT NOT NULL,
    "fatherName" TEXT,
    "className" TEXT NOT NULL,
    "sectionName" TEXT NOT NULL,
    "dateOfBirth" DATE,
    "admissionDate" DATE,
    "gender" TEXT,
    "religion" TEXT,
    "cnicOrBForm" TEXT,
    "parentCnic" TEXT,
    "contactNumber" TEXT,
    "semisCode" TEXT,
    "motherTongue" TEXT,
    "serialNumber" TEXT,
    "sourceName" TEXT,
    "sourceStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeneralRegisterEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GeneralRegisterEntry_grNumber_key" ON "GeneralRegisterEntry"("grNumber");
CREATE INDEX "GeneralRegisterEntry_className_sectionName_idx" ON "GeneralRegisterEntry"("className", "sectionName");
