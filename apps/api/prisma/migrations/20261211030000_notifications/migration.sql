-- CreateEnum
CREATE TYPE "NotificationKind" AS ENUM ('PURCHASE_CONFIRMED', 'ENROLLMENT_GRANTED', 'INSTRUCTOR_APPROVED', 'INSTRUCTOR_REJECTED', 'COURSE_APPROVED', 'COURSE_CHANGES_REQUESTED', 'REFUND_REQUESTED', 'REFUND_CONFIRMED', 'REFUND_REJECTED', 'REFUND_FAILED', 'CERTIFICATE_ISSUED');

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "event_key" TEXT NOT NULL,
    "kind" "NotificationKind" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "mail_subject" TEXT,
    "reference_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "read_at" TIMESTAMPTZ(3),
    "sent_at" TIMESTAMPTZ(3),
    "next_attempt_at" TIMESTAMPTZ(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "notifications_event_key_key" ON "notifications"("event_key");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_id_idx" ON "notifications"("user_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE INDEX "notifications_next_attempt_at_idx" ON "notifications"("next_attempt_at");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Preserve previously queued receipts during the worker transition.
INSERT INTO notifications (id, user_id, event_key, kind, title, message, href, mail_subject, reference_id, created_at, next_attempt_at)
SELECT gen_random_uuid(), o.buyer_id, 'refund:' || r.id || ':COMPLETED:' || r.attempt, 'REFUND_CONFIRMED',
       'Reembolso confirmado', 'Confirmamos o estorno de ' || o.course_title || '. Pedido ' || o.id || '.',
       '/pedidos/' || o.id || '/reembolso/confirmado', 'EduFlow | Reembolso confirmado', r.id,
       COALESCE(r.resolved_at, r.requested_at), r.next_attempt_at
FROM refunds r JOIN orders o ON o.id = r.order_id
WHERE r.status = 'COMPLETED' AND r.notified_at IS NULL
ON CONFLICT (event_key) DO NOTHING;

