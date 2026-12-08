# tenant-portal

ビルの入居者（テナント）が困りごとを質問すると、
そのビルのマニュアルにもとづく答えを返す Web アプリ。

## 言葉
- 返事は日本語で書く。docs/ の文書、コミットメッセージ、画面の文言、コードのコメントも日本語で書く（スキルの本文が英語でも、作るものは日本語）
- 説明は、プログラミングを学び始めた人に分かる言葉で書く。新しい言葉を使うときは、ひとことで意味を添える

## 技術
- Node.js 22.18 以上（おすすめは 24。.node-version に書いてある）
- Next.js（App Router）と TypeScript。Cloudflare Workers で動かす
- データベースは Cloudflare D1（コードからの名前は DB）
- LLM は Claude の API。テストは Vitest（npm test）

## 作業の決まり
- 実装の前にテストを書く。テストのファイルは、頼まれない限り変えない
- 変更は小さく分け、ユーザーストーリー1つごとにコミットする
- 秘密の値は .dev.vars に書き、コードやコミットに入れない
- 設計書は docs/ に置く

## 守ってほしい条件
- 回答の根拠は、そのビルのマニュアルだけにする
- ガス、電気、消防設備の操作手順には答えない

## コマンド
- `npm run dev`：開発用のサーバ（http://localhost:3000）。D1 は、手元の代わりのデータベース（.wrangler/state）を使う
- `npm test`：テスト。1つのファイルだけなら `npm test -- ask`
- `npx tsc --noEmit`：型の確認。`npm run lint`：書き方の確認
- `npm run preview`：Workers と同じ仕組みで、手元で動かす
- `npx wrangler d1 migrations apply tenant-portal-db --local`：migrations/ の SQL で、手元の表を作る
- `npm run seed -- 2026` のあと `npx wrangler d1 execute tenant-portal-db --local --file=seed/seed.sql`：見本のデータ（3つのビル）を入れる。ログインのコードは YURAKU-2026（有楽町Aビル）・OTEMACHI-2026（大手町Aビル）・MARUNOUCHI-2026（丸の内Aビル）。管理者用のコードは YURAKU-ADMIN-2026・OTEMACHI-ADMIN-2026・MARUNOUCHI-ADMIN-2026（`npm run seed -- 2026 <管理者用の文字>` で別にできる）
- `npm run admin-code -- 決めた文字` のあと `npx wrangler d1 execute tenant-portal-db --local --file=seed/admin-code.sql`（本番は `--remote`）：3つのビルの管理者用のコードだけを変える。決めた文字は秘密の値なので、会話、コード、コミットに出さない。本番では12文字以上にする
- `npx wrangler d1 execute tenant-portal-db --local --command "SELECT * FROM buildings"`：手元の表の中身を見る
- `npm run cf-typegen`：wrangler.jsonc や .dev.vars の名前を変えたら、型（cloudflare-env.d.ts）を作り直す

## フォルダ
- app/：画面（page.tsx）と API（app/api/**/route.ts）
- src/lib/：API の中で使う部品。データベースは src/lib/db.ts の `getDb()` から使う
- src/schemas/：Zod のスキーマ。prompts/：AI への指示。tests/：テスト
- migrations/：表を作る SQL（D1 のマイグレーション）。docs/：設計書（rfp.md が依頼書）
- wrangler.jsonc：Cloudflare の設定（D1 のバインディングなど）。open-next.config.ts：Next.js を Workers で動かす仕組みの設定

## 見本のデータが使う表と列（変えない）
- scripts/seed.mts が、seed/buildings.json の3つのビルのマニュアル（seed/manuals/ の Word・PowerPoint・PDF から取り出した文字）とよくある質問を、次の表と列に入れる。表を作るときは、この表と列を必ず入れる（列を足すのはよい）
  - buildings(name, access_code_hash, center_phone)
  - manual_pages(building_id, page, title, content)
  - faqs(building_id, category, question, answer)

## 用意してある部品（変えない）
- `getDb()`（src/lib/db.ts）：D1 を使う入口
- `apiError(status, code, message)`（src/lib/errors.ts）：エラーを `{ "error": { "code": "...", "message": "..." } }` の形で返す
- `req(method, url, body?, sid?)`（tests/helpers.ts）：テストから API を呼ぶ

## 決めた名前（自分で書き足す）
ここは、設計で決めた名前を書き足していく場所です。書いた名前は、そのあとの Claude Code の作業で、毎回そのとおりに使われます。
- テーブルと列：（くわしくは docs/db.md）
  - buildings(id INTEGER PRIMARY KEY, name TEXT NOT NULL, access_code_hash TEXT NOT NULL UNIQUE, center_phone TEXT, admin_code_hash TEXT)（admin_code_hash は同じ値を2つ入れない）
  - sessions(id TEXT NOT NULL PRIMARY KEY, building_id INTEGER NOT NULL REFERENCES buildings(id), created_at TEXT NOT NULL DEFAULT (datetime('now')), expires_at TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'tenant' CHECK (role IN ('tenant', 'admin')))
  - login_attempts(id INTEGER PRIMARY KEY, device_id TEXT NOT NULL UNIQUE, failed_count INTEGER NOT NULL DEFAULT 0, locked_until TEXT, updated_at TEXT NOT NULL DEFAULT (datetime('now')))
  - manual_pages(id INTEGER PRIMARY KEY, building_id INTEGER NOT NULL REFERENCES buildings(id), page INTEGER NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL)
  - faqs(id INTEGER PRIMARY KEY, building_id INTEGER NOT NULL REFERENCES buildings(id), category TEXT NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0)
  - inquiries(id INTEGER PRIMARY KEY, building_id INTEGER NOT NULL REFERENCES buildings(id), session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL, question TEXT NOT NULL, answer TEXT, urgency TEXT CHECK (urgency IN ('high', 'medium', 'low')), category TEXT, source_page INTEGER, resolved INTEGER CHECK (resolved IN (0, 1)), created_at TEXT NOT NULL DEFAULT (datetime('now')))
- API と返す形、エラーの code：（くわしくは docs/api.md）
  - POST /api/session：{ code } → 200 { "ok": true } と Set-Cookie（sid。期限は SESSION_DAYS 日＝1日。端末の目印は Cookie の device_id）。管理者用のコードなら { "ok": true, "role": "admin" }。失敗は INVALID_CODE、LOGIN_LOCKED
  - DELETE /api/session：送るものなし → 204（中身なし。ログインしていなくても 204）
  - POST /api/ask：{ question }（1〜500文字）→ 200 { answer, urgency, category, source_page, sources } とヘッダー X-Inquiry-Id（inquiries の id）。urgency は high・medium・low、source_page は数か null、sources は [{ page, title, quote }] を2つまで（根拠がなければ []。quote は文字か null）。失敗は INVALID_QUESTION、NOT_LOGGED_IN、INTERNAL_ERROR、LLM_UNAVAILABLE
  - POST /api/feedback：{ inquiry_id, resolved }（resolved は true か false）→ 204（中身なし）。失敗は INVALID_FEEDBACK、NOT_LOGGED_IN、INQUIRY_NOT_FOUND
  - エラーの code：INVALID_QUESTION（400。質問が空か、500文字より長い）、INVALID_FEEDBACK（400。送るものの形が違う）、INVALID_CODE（401。コードが違うか、空）、NOT_LOGGED_IN（401。ログインしていないか、24時間たった）、INQUIRY_NOT_FOUND（404。自分のログインで送った質問が見つからない）、LOGIN_LOCKED（429。5回つづけて間違え、15分間ログインできない）、TOO_MANY_REQUESTS（429。質問の回数の上限。取り決めだけで、MVP では作らない）、INTERNAL_ERROR（500。個人情報を伏せる処理の失敗など、思わぬ失敗。どの API でも使う）、LLM_UNAVAILABLE（503。AI が使えないか、回答の形が読み取れない）
- 画面：/login（ログイン）、/（ホーム）、/ask（相談する）、/manual（マニュアル。ログインしたビルの全ページ。p.3 へのリンクは /manual#p3 で、新しいタブで開く。API は作らず、サーバが manual_pages から読む）。管理者用は /admin（未解決と解決率）、/admin/resolved（解決済み）、/admin/all（すべて）で、どれも検索は ?q=。API は作らず、サーバが inquiries から読む
- AI の回答の形：AnswerSchema と型 Answer（src/schemas/answer.ts。AI への指示は prompts/answer.md）
  - answer：回答の文（空は不可）
  - urgency：high（緊急）・medium（急ぎ）・low（どちらでもない）。値の一覧は URGENCIES
  - category：火災・煙／けが・急病／防犯／安否確認／空調／ゴミ／入退館／水回り／照明／その他 のどれか1つ（「火災・煙」「けが・急病」は、それぞれで1つの値）。値の一覧は CATEGORIES
  - source_page：いちばん関係の深い根拠のページ番号（整数）。sources の1つ目の page と同じ。根拠のページがないときは null（マニュアルに答えがない、ガス・電気・消防設備の操作手順を断る、緊急や急ぎで連絡の案内だけをする）
  - sources：根拠の一覧 [{ page, quote }]。2つまで（超えた分はサーバが外す）。quote は文字か null。source_page が null のときは []。title は AI に書かせず、サーバがデータベースから入れる
- 関数：
  - src/lib/session.ts：hashCode(code)、findBuildingIdByCode(code)、createSession(buildingId) → { sid, maxAge }、getSession(sid) → Session か null（Session は { id, building_id, building_name, center_phone }。期限切れは null）、deleteSession(sid)
  - src/lib/login-attempts.ts：isLocked(deviceId)、recordFailure(deviceId)（止めることになったら true）、clearFailures(deviceId)
  - src/lib/cookies.ts：readCookie(request, name)、buildCookie(name, value, maxAge)
  - src/schemas/session.ts：LoginSchema（POST /api/session の入力）
  - tests/fake-db.ts：createFakeDb()（テスト用の、D1 の代わりのデータベース）
  - src/lib/manual.ts：searchManual(buildingId, question) → ManualPage[]（質問に近いページを、近い順に3つまで。なければ []。ManualPage は { page, title, content }）
  - src/lib/masking.ts：maskPersonalInfo(text) → { text, replacements }（個人情報を記号に置き換える。AI に送るのと記録するのは text だけ）、restorePersonalInfo(text, replacements)（記号を元の値に戻す。戻した文は保存しない）。決まりは docs/masking.md
  - src/lib/manual.ts（追加）：getManualPages(buildingId) → ManualPage[]（ビルの全ページを、番号の順に）
  - src/lib/llm.ts：generateAnswer({ building, pages, question }) → Answer（AI を1回だけ呼ぶ。question は伏せたあとの文。使えないときや、形が読み取れないときは、エラーを投げる）
  - src/lib/inquiries.ts：saveInquiry({ session, question, answer }) → id（伏せたままの文を記録する。回答を作れなかったら answer は null）
  - src/schemas/ask.ts：AskSchema（POST /api/ask の入力）
  - app/app-header.tsx：AppHeader（ログインのあとの画面で共通の、いちばん上の帯）。app/ask/answer-view.tsx：AnswerView と型 AskResult（回答と根拠の表示）
  - src/lib/emergency.ts：detectEmergency(question) → 緊急なら、あわせて出す番号の一覧（["119"] など。なければ []）、緊急でなければ null（画面とサーバの両方で使う。緊急の言葉を足すときは、ここと tests/emergency.test.ts）、emergencyNumbers(category)（AI の分類から、あわせて出す番号を決める）
  - app/ask/phone-notice.tsx：EmergencyNotice（緊急の大きな電話番号）、UrgentNotice（急ぎの電話番号）
  - src/lib/inquiries.ts（追加）：saveFeedback({ session, inquiryId, resolved }) → 自分のログインの質問があれば true、なければ false（もう結果が入っていれば、最初の結果を残す）
  - src/schemas/feedback.ts：FeedbackSchema（POST /api/feedback の入力）。app/ask/feedback-buttons.tsx：FeedbackButtons（「解決した」「解決しなかった」のボタンと、押したあとの案内）
  - src/lib/session.ts（追加）：isAdminCode(code)（-ADMIN- を含めば true）、findBuildingIdByAdminCode(code)、createSession(buildingId, role?)（role は "tenant" か "admin"。書かなければ tenant）、getAdminSession(sid) → Session か null（管理者のログインだけ）
  - src/lib/inquiries.ts（追加）：listInquiries(buildingId) → InquiryRow[]（ビルの質問を、状態を付けて新しい順に。状態 InquiryStatus は 解決した／解決しなかった／該当なし／緊急／未回答。決まりは docs/db.md）、formatResolutionRate(inquiries) → 「60%（3/5）」か「—」（検索で絞る前の一覧を渡す）、searchInquiries(inquiries, keyword) → 質問か回答に keyword を含むものだけ
  - src/schemas/admin.ts：SearchSchema（管理者用の3ページの検索の言葉）
  - app/admin/require-admin.ts：requireAdmin()（管理者のログインを返す。管理者でなければ /login に移す。管理者用のページは、必ず最初に呼ぶ）。app/admin/inquiry-table.tsx：InquiryTable（質問の一覧の表）。app/admin/search-bar.tsx：SearchBar（3ページで共通の検索バー）。app/app-header.tsx の ADMIN_LINKS（管理者用のタブ）

## コードの決まり
- SQL の値は `getDb().prepare("SELECT ... WHERE building_id = ?").bind(id)` のように `?` で渡す。文字列をつなげて SQL を作らない
- 見せるデータは、いつもログインしたビルの分だけにする（building_id で絞る）
- API のエラーは `apiError(状態の番号, "CODE", "画面に出す日本語")` で、`{ "error": { "code": "...", "message": "..." } }` の形で返す
- 入力は Zod で確かめてから使う
- 表、列、API、エラーの code、関数の名前は、CLAUDE.md の「決めた名前」と docs/ の設計書（db.md、api.md）に従う
- Claude のモデル名は src/lib/llm.ts の1か所の定数にする。LLM は1回の質問につき1回だけ呼ぶ
- 秘密の値は、サーバで動くコードで `getCloudflareContext().env` から読む。"use client" のファイルでは使わない
- テストでは、データベースと LLM を本物につながず、`vi.mock` で src/lib の部品を置き換える

## スキル（.claude/skills）
- 工程ごとのスキル（日本語）：requirements、mock、db-design、api-design、ai-design、tdd、deploy、architecture。依頼文の中でスキルの名前を挙げるか、`/名前` と打って使う
- 困ったときのスキル（日本語）：bootcamp-guide（いま使うスキルの案内）、ask-mentor（メンターへの質問を整える）、wait-what-ja（言葉の言い換え）
- 工程ごとのスキルが中で呼ぶスキル（英語。Addy Osmani、Matt Pocock、Cloudflare のもの）：grilling、spec-driven-development、frontend-ui-engineering、api-and-interface-design、security-and-hardening、test-driven-development、incremental-implementation、debugging-and-error-recovery、shipping-and-launch、documentation-and-adrs、wrangler、workers-best-practices。出どころとライセンスは THIRD_PARTY_NOTICES.md
- 英語のスキルを読んだあとも、返事と作るファイルは日本語で書く
- スキルが作るのは下書きなので、読んで直してから採る

## Next.js の注意書き
@AGENTS.md
