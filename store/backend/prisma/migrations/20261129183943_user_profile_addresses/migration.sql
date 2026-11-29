-- Names were a single field; keep the old value as the first name.
UPDATE "User" SET "firstName" = "name" WHERE "name" IS NOT NULL AND "firstName" IS NULL;

-- At most one default address per user, enforced by the database.
CREATE UNIQUE INDEX "Address_one_default_per_user" ON "Address" ("userId") WHERE "isDefault";

ALTER TABLE "User"
    ADD CONSTRAINT "User_nationality_chk" CHECK ("nationality" IS NULL OR "nationality" ~ '^[A-Z]{2}$'),
    ADD CONSTRAINT "User_phone_chk" CHECK ("phone" IS NULL OR "phone" ~ '^\+[1-9][0-9]{6,14}$'),
    ADD CONSTRAINT "User_birth_chk" CHECK ("birthDate" IS NULL OR "birthDate" <= CURRENT_DATE);

ALTER TABLE "Address"
    ADD CONSTRAINT "Address_country_chk" CHECK ("country" ~ '^[A-Z]{2}$'),
    ADD CONSTRAINT "Address_phone_chk" CHECK ("phone" ~ '^\+[1-9][0-9]{6,14}$');