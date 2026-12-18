USE trovui;

ALTER TABLE users
  ADD COLUMN account_status VARCHAR(16) NOT NULL DEFAULT 'active',
  ADD CONSTRAINT chk_user_account_status CHECK (account_status IN ('active','disabled'));

CREATE TABLE IF NOT EXISTS push_tokens (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  expo_push_token VARCHAR(255) NOT NULL UNIQUE,
  platform VARCHAR(16) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_push_token_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_push_token_user(user_id)
);

CREATE TABLE IF NOT EXISTS admin_action_logs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  actor_id BIGINT NOT NULL,
  target_user_id BIGINT NOT NULL,
  action VARCHAR(32) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_admin_action_actor FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT fk_admin_action_target FOREIGN KEY (target_user_id) REFERENCES users(id),
  INDEX idx_admin_action_target(target_user_id, id)
);
 