-- Migration number: 0001
-- 最初の表を作る。列の説明は docs/db.md
-- 日時は、どの列も UTC（世界の標準の時刻）の 'YYYY-MM-DD HH:MM:SS' の形で入れる

-- ビル
CREATE TABLE buildings (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  access_code_hash TEXT NOT NULL UNIQUE, -- ログインのコードの SHA-256（コードそのものは入れない）
  center_phone TEXT
);

-- ログインしている人（どのビルの人か、いつまで有効か）
CREATE TABLE sessions (
  id TEXT NOT NULL PRIMARY KEY,
  building_id INTEGER NOT NULL REFERENCES buildings(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

-- ログインの失敗（同じ端末から5回つづけて間違えたら、15分間止める）
CREATE TABLE login_attempts (
  id INTEGER PRIMARY KEY,
  device_id TEXT NOT NULL UNIQUE, -- 1つの端末に1行
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT, -- NULL は、止めていない
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- マニュアルのページ
CREATE TABLE manual_pages (
  id INTEGER PRIMARY KEY,
  building_id INTEGER NOT NULL REFERENCES buildings(id),
  page INTEGER NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL
);

-- よくある質問（MVP の画面では使わない。見本のデータが入る）
CREATE TABLE faqs (
  id INTEGER PRIMARY KEY,
  building_id INTEGER NOT NULL REFERENCES buildings(id),
  category TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0
);

-- 質問と回答の記録（question と answer は、個人情報を伏せたあとの文だけを入れる）
CREATE TABLE inquiries (
  id INTEGER PRIMARY KEY,
  building_id INTEGER NOT NULL REFERENCES buildings(id),
  session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL, -- 古いログインを消しても、質問の記録は残す
  question TEXT NOT NULL,
  answer TEXT,
  urgency TEXT CHECK (urgency IN ('high', 'medium', 'low')),
  category TEXT,
  source_page INTEGER,
  resolved INTEGER CHECK (resolved IN (0, 1)), -- NULL は押していない、1 は解決した、0 は解決しなかった
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 索引（よく絞り込む列を速く探すための目次）
CREATE INDEX idx_sessions_building_id ON sessions(building_id);
CREATE INDEX idx_manual_pages_building_id ON manual_pages(building_id);
CREATE INDEX idx_faqs_building_id ON faqs(building_id);
CREATE INDEX idx_inquiries_building_id ON inquiries(building_id);
CREATE INDEX idx_inquiries_session_id ON inquiries(session_id);
