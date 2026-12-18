BEGIN;

ALTER TABLE "SchoolSettings" ALTER COLUMN "name" SET DEFAULT 'Govt. Boys High School Thari Mirwah';

-- Replace legacy defaults only. Preserve school-specific contact details.
UPDATE "SchoolSettings"
SET "name" = 'Govt. Boys High School Thari Mirwah'
WHERE lower(trim("name")) IN ('shabeeran mustafa school bhudal abad', 'shabeeran mustafa school');

UPDATE "SchoolSettings"
SET "address" = 'Thari Mirwah, Khairpur, Sindh, Pakistan'
WHERE lower(trim("address")) IN (
    'bhudal abad, thari mirwah, khairpur, sindh, pakistan',
    'bhudal abad, sindh, pakistan',
    'bhudal abad, sindh'
);

COMMIT;
