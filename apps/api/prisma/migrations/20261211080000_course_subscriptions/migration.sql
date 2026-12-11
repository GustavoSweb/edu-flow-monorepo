-- CreateEnum
CREATE TYPE "CourseSubscriptionState" AS ENUM ('PENDING', 'ACTIVE', 'ENDING', 'ENDED');

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "monthly_price_cents" INTEGER;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "stripe_invoice_id" TEXT,
ADD COLUMN     "subscription_id" UUID;

-- CreateTable
CREATE TABLE "course_subscriptions" (
    "id" UUID NOT NULL,
    "buyer_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "monthly_cents" INTEGER NOT NULL,
    "status" "CourseSubscriptionState" NOT NULL DEFAULT 'PENDING',
    "open_key" TEXT,
    "stripe_session_id" TEXT,
    "stripe_id" TEXT,
    "paid_through" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "course_subscriptions_open_key_key" ON "course_subscriptions"("open_key");

-- CreateIndex
CREATE UNIQUE INDEX "course_subscriptions_stripe_session_id_key" ON "course_subscriptions"("stripe_session_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_subscriptions_stripe_id_key" ON "course_subscriptions"("stripe_id");

-- CreateIndex
CREATE INDEX "course_subscriptions_buyer_id_created_at_idx" ON "course_subscriptions"("buyer_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_stripe_invoice_id_key" ON "orders"("stripe_invoice_id");

-- AddForeignKey
ALTER TABLE "course_subscriptions" ADD CONSTRAINT "course_subscriptions_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_subscriptions" ADD CONSTRAINT "course_subscriptions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "course_subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

