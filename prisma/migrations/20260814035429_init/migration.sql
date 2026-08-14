-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "username" VARCHAR(100) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" VARCHAR(20) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "code" VARCHAR(100),

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "position" VARCHAR(255),
    "department_id" UUID,
    "user_id" UUID,

    CONSTRAINT "staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "locations" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "address" TEXT,

    CONSTRAINT "locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedules" (
    "id" UUID NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "week_start" DATE NOT NULL,
    "week_end" DATE NOT NULL,
    "visibility" VARCHAR(20) NOT NULL,
    "owner_id" UUID NOT NULL,

    CONSTRAINT "schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_collaborators" (
    "id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "permission" VARCHAR(20) NOT NULL,

    CONSTRAINT "schedule_collaborators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_entries" (
    "id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "session" VARCHAR(20) NOT NULL,
    "start_time" TIME(0),
    "end_time" TIME(0),
    "content" TEXT NOT NULL,
    "location_id" UUID,

    CONSTRAINT "schedule_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_entry_chairs" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,

    CONSTRAINT "schedule_entry_chairs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_entry_participants" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,

    CONSTRAINT "schedule_entry_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_entry_preparations" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,

    CONSTRAINT "schedule_entry_preparations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "departments_name_key" ON "departments"("name");

-- CreateIndex
CREATE UNIQUE INDEX "staff_user_id_key" ON "staff"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_collaborators_schedule_id_user_id_key" ON "schedule_collaborators"("schedule_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_entry_chairs_entry_id_staff_id_key" ON "schedule_entry_chairs"("entry_id", "staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_entry_participants_entry_id_staff_id_key" ON "schedule_entry_participants"("entry_id", "staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedule_entry_preparations_entry_id_department_id_key" ON "schedule_entry_preparations"("entry_id", "department_id");

-- AddForeignKey
ALTER TABLE "staff" ADD CONSTRAINT "staff_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "staff" ADD CONSTRAINT "staff_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_collaborators" ADD CONSTRAINT "schedule_collaborators_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedules"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_collaborators" ADD CONSTRAINT "schedule_collaborators_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_entries" ADD CONSTRAINT "schedule_entries_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedules"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_entries" ADD CONSTRAINT "schedule_entries_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_entry_chairs" ADD CONSTRAINT "schedule_entry_chairs_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "schedule_entries"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_entry_chairs" ADD CONSTRAINT "schedule_entry_chairs_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_entry_participants" ADD CONSTRAINT "schedule_entry_participants_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "schedule_entries"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_entry_participants" ADD CONSTRAINT "schedule_entry_participants_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_entry_preparations" ADD CONSTRAINT "schedule_entry_preparations_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "schedule_entries"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "schedule_entry_preparations" ADD CONSTRAINT "schedule_entry_preparations_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
