-- Run once in TiDB Cloud before deploying the image upload API.
USE trovui;

CREATE TABLE IF NOT EXISTS room_images (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  room_id BIGINT NOT NULL,
  sort_order INT NOT NULL,
  is_thumbnail BOOLEAN NOT NULL DEFAULT FALSE,
  content_type VARCHAR(40) NOT NULL,
  image_data MEDIUMBLOB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_room_image_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  INDEX idx_room_images_order (room_id, sort_order)
);
