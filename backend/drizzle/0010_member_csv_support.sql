ALTER TABLE "users" ALTER COLUMN "phone_number" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "last_name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "full_name" varchar(255);
--> statement-breakpoint
UPDATE "users" SET "full_name" = trim(concat_ws(' ', "first_name", "last_name")) WHERE "full_name" IS NULL;
