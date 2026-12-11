-- Publication approval is separate from the physical occupancy of a room.
ALTER TABLE users DROP CHECK users_chk_1;
ALTER TABLE users ADD CONSTRAINT chk_users_role CHECK (role IN ('tenant','landlord','admin'));

ALTER TABLE rooms
  ADD COLUMN review_status VARCHAR(16) NOT NULL DEFAULT 'pending',
  ADD COLUMN review_note VARCHAR(1000) NULL,
  ADD COLUMN reviewed_by BIGINT NULL,
  ADD COLUMN reviewed_at TIMESTAMP NULL,
  ADD COLUMN submission_version INT NOT NULL DEFAULT 1,
  ADD CONSTRAINT chk_room_review_status CHECK (review_status IN ('pending','approved','rejected','hidden')),
  ADD CONSTRAINT fk_room_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id),
  ADD INDEX idx_room_publication(review_status,status,district,price);

CREATE TABLE room_reviews (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  room_id BIGINT NOT NULL,
  actor_id BIGINT NULL,
  action VARCHAR(16) NOT NULL CHECK (action IN ('submitted','approved','rejected','hidden')),
  reason VARCHAR(1000) NOT NULL DEFAULT '',
  submission_version INT NOT NULL,
  snapshot JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (room_id) REFERENCES rooms(id),
  FOREIGN KEY (actor_id) REFERENCES users(id),
  INDEX idx_review_history(room_id,id)
);

-- Existing rooms await the first human review; lease and invoice history stays intact.
INSERT INTO room_reviews(room_id,actor_id,action,reason,submission_version,snapshot)
SELECT id,NULL,'submitted','Tin hiện có được đưa vào hàng chờ khi bật kiểm duyệt.',1,
  JSON_OBJECT('title',title,'address',address,'district',district,'price',price,'area',area,
    'type',type,'image',image,'description',description,'status',status)
FROM rooms;
