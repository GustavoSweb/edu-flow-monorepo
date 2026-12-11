ALTER TABLE refunds ADD COLUMN reviewer_id UUID, ADD COLUMN notified_at TIMESTAMPTZ(3);
ALTER TABLE refunds ADD CONSTRAINT refunds_reviewer_id_fkey
  FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE;
