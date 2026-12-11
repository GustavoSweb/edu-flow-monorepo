CREATE INDEX "orders_course_id_confirmed_at_idx" ON "orders"("course_id", "confirmed_at");
CREATE INDEX "enrollments_course_id_enrolled_at_idx" ON "enrollments"("course_id", "enrolled_at");
CREATE INDEX "refunds_status_resolved_at_idx" ON "refunds"("status", "resolved_at");
