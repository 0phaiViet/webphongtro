-- Run once on the target database before deploying the room-location update.
USE trovui;

ALTER TABLE rooms
  MODIFY COLUMN district VARCHAR(150) NOT NULL,
  ADD COLUMN map_url VARCHAR(2048) NULL AFTER district;
