-- Saved projects in Explore: a user can save (bookmark) another user's shared
-- project to find it again under Explore > Saved. Deleting the user or the
-- project removes the save. A saved project only shows while it is still
-- shared and Complete; the row stays, so it comes back if shared again.
--
-- Run against the existing live database:
--   mysql -u root -p constructest < db/migrations/047_explore_saves.sql

USE constructest;

CREATE TABLE IF NOT EXISTS explore_saves (
  user_id INT UNSIGNED NOT NULL,
  project_id INT UNSIGNED NOT NULL,
  saved_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, project_id),
  CONSTRAINT fk_explore_saves_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_explore_saves_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB;
