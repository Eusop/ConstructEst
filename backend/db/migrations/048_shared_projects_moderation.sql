-- Admin moderation of Explore: an admin can remove a shared project from
-- Explore with a reason. The reason is kept on the project so its owner sees
-- why on the project's share switch; it clears when the owner shares again.
-- Removals go in the admin activity log under a new Shared Projects category.
--
-- Run against the existing live database:
--   mysql -u root -p constructest < db/migrations/048_shared_projects_moderation.sql

USE constructest;

ALTER TABLE projects
  ADD COLUMN explore_removed_reason VARCHAR(255) NULL AFTER floor_plan_preview,
  ADD COLUMN explore_removed_at TIMESTAMP NULL AFTER explore_removed_reason;

ALTER TABLE admin_activity_log
  MODIFY category ENUM('user_management', 'store_management', 'shared_projects') NOT NULL;

-- Projects shared before the shared_at fix got no date. Give them one so
-- "newest first" and the shared date work; the real date is not known.
UPDATE projects SET shared_at = NOW() WHERE share_in_explore = 1 AND shared_at IS NULL;
