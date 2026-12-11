UPDATE orders o SET instructor_id = c.owner_id
FROM courses c
WHERE c.id = o.course_id AND o.instructor_id IS NULL;

INSERT INTO payouts (id, order_id, instructor_id, gross_cents, platform_fee_cents, scheduled_for, next_attempt_at)
SELECT gen_random_uuid(), id, instructor_id, total_cents, round(total_cents::numeric * 0.20)::int,
       confirmed_at + interval '192 hours', confirmed_at + interval '192 hours'
FROM orders
WHERE status = 'PAID' AND stripe_intent_id IS NOT NULL AND confirmed_at IS NOT NULL AND total_cents > 0
ON CONFLICT (order_id) DO NOTHING;
