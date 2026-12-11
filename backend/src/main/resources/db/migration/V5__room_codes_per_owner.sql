CREATE TEMPORARY TABLE room_code_backfill (
  room_id BIGINT PRIMARY KEY,
  code VARCHAR(16) NOT NULL
);

INSERT INTO room_code_backfill(room_id, code)
SELECT id, CONCAT('P', LPAD(ROW_NUMBER() OVER (PARTITION BY owner_id ORDER BY id), 3, '0'))
FROM rooms;

ALTER TABLE rooms DROP INDEX uq_room_code;

UPDATE rooms r
JOIN room_code_backfill b ON b.room_id=r.id
SET r.code=b.code;

DROP TEMPORARY TABLE room_code_backfill;

ALTER TABLE rooms ADD CONSTRAINT uq_owner_room_code UNIQUE (owner_id, code);
