-- Migration number: 0002
-- 管理者用のログインを足す。列の説明は docs/db.md

-- 管理者用のコードの SHA-256（コードそのものは入れない）。NULL は、管理者用のコードがまだないビル
ALTER TABLE buildings ADD COLUMN admin_code_hash TEXT;
CREATE UNIQUE INDEX idx_buildings_admin_code_hash ON buildings(admin_code_hash);

-- だれのログインか。tenant は入居者、admin は管理者
ALTER TABLE sessions ADD COLUMN role TEXT NOT NULL DEFAULT 'tenant' CHECK (role IN ('tenant', 'admin'));
