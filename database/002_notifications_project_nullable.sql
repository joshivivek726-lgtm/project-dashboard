-- Weekly report notifications are not tied to a single project.
ALTER TABLE notifications ALTER COLUMN project_id DROP NOT NULL;
