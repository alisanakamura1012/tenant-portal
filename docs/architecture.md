# アプリの構成

2026-12-08 の時点で、コードと Cloudflare にあるものだけを書いています。API のくわしい約束は [api.md](api.md)、表と列は [db.md](db.md)、個人情報を伏せる決まりは [masking.md](masking.md) にあります。

## この文書で使う言葉
- **Cloudflare Workers**：Cloudflare のサーバの上で、プログラムを動かす仕組み
- **OpenNext**：Next.js で作ったアプリを、Workers で動く形に変える道具
- **D1**：Cloudflare のデータベース
- **バインディング**：Workers のプログラムから、D1 などを決めた名前で使えるようにするつながり
- **セッション**：ログインの記録。sessions の表に1行ずつ入る
- **Workers Builds**：GitHub に送ったコードを、Cloudflare が自動で組み立てて公開する仕組み

## 1. 構成図

```mermaid
flowchart LR
  browser["ブラウザ<br/>（入居者・管理者）"]

  subgraph worker["Cloudflare Workers：tenant-portal（Next.js を OpenNext で動かす）"]
    pages["画面（app/）<br/>/login、/、/ask、/manual<br/>/admin、/admin/resolved、/admin/all"]
    api["API（app/api/）<br/>/api/session、/api/ask、/api/feedback"]
    lib["部品<br/>src/lib/"]
    schemas["入力と回答の形<br/>src/schemas/"]
    prompt["AI への指示<br/>prompts/answer.md"]
  end

  d1[("D1：tenant-portal-db<br/>buildings、sessions、login_attempts<br/>manual_pages、inquiries、faqs")]
  claude["Claude の API"]
  github["GitHub<br/>main ブランチ"]
  builds["Workers Builds"]

  browser -->|"HTTPS：画面を開く（Cookie の sid）"| pages
  browser -->|"HTTPS：JSON を送る（Cookie の sid と device_id）"| api
  pages --> lib
  api --> lib
  pages -->|"検索の言葉を確かめる"| schemas
  api -->|"入力を確かめる"| schemas
  lib -->|"AI の回答の形を確かめる"| schemas
  lib -->|"読み込む"| prompt
  lib -->|"バインディング DB"| d1
  lib -->|"HTTPS：AI への指示、ビルの名前と電話番号、マニュアル、伏せたあとの質問（ANTHROPIC_API_KEY）"| claude
  github -->|"push を知らせる"| builds
  builds -->|"組み立てて本番に公開"| worker
```

- ブラウザは、D1 と Claude の API に直接つながりません。必ず Workers を通ります。
- /login のほかの画面は、開くたびに、サーバが D1 でログインを確かめてから作ります。API を使うのは、ログイン、ログアウト、質問、「解決した／解決しなかった」の4つの操作だけです。
- device_id は、ログインを間違えた回数を数えるための、端末の目印です。使うのは POST /api/session だけです。
- faqs は、表と見本のデータだけがあり、いまの画面と API では使っていません。
- wrangler.jsonc には、DB のほかに ASSETS、IMAGES、WORKER_SELF_REFERENCE のバインディングもあります。Next.js を Workers で動かす仕組みのための設定で、app/ と src/ のコードからは直接使わないので、図では省いています。
- Workers Builds が公開するのはプログラムです。D1 の表は、`npx wrangler d1 migrations apply tenant-portal-db --remote` で、人が別に変えます。

## 2. 部品の表

### 画面と API

| 部品 | 役割 | 動く場所 | 関係するファイル |
|---|---|---|---|
| /login | コードを入れてログインする | Workers とブラウザ | app/login/ |
| /（ホーム） | 相談の入口と、管理センターの電話番号を出す | Workers | app/page.tsx |
| /ask（相談する） | 質問を送り、回答と根拠を出す。緊急なら、AI を待たずに電話番号を出す | Workers とブラウザ | app/ask/、src/lib/emergency.ts |
| /manual（マニュアル） | ログインしたビルのマニュアルを、全ページ出す | Workers | app/manual/page.tsx |
| /admin、/admin/resolved、/admin/all | 管理者が、自分のビルの質問を見て検索する。/admin には解決率も出す | Workers | app/admin/ |
| 画面で共通の部品 | いちばん上の帯（AppHeader）、全体の枠、画面を作れなかったときの表示 | Workers とブラウザ | app/app-header.tsx、app/layout.tsx、app/error.tsx |
| POST /api/session、DELETE /api/session | ログインとログアウト | Workers | app/api/session/route.ts |
| POST /api/ask | 質問に答える（3章） | Workers | app/api/ask/route.ts |
| POST /api/feedback | 「解決した／解決しなかった」を記録する | Workers | app/api/feedback/route.ts |

「Workers とブラウザ」は、サーバが画面を作り、ボタンや入力欄の動きはブラウザが受け持つという意味です。ほかの画面でも、上の帯の「ログアウト」（app/logout-button.tsx）はブラウザで動きます。

### サーバの部品

| 部品 | 役割 | 使う表 |
|---|---|---|
| src/lib/db.ts | `getDb()`：D1 を使う入口 | － |
| src/lib/session.ts | コードからビルを探し、セッションを作る、確かめる、消す。管理者かどうかは `getAdminSession()` で確かめる | buildings、sessions |
| src/lib/login-attempts.ts | 5回つづけて間違えた端末のログインを、15分間止める | login_attempts |
| src/lib/cookies.ts | Cookie（sid と device_id）を読む、作る | － |
| src/lib/masking.ts | 個人情報を記号に置き換える `maskPersonalInfo()` と、元に戻す `restorePersonalInfo()` | － |
| src/lib/manual.ts | `searchManual()`：質問と同じ言葉の多いページを、3つまで選ぶ。`getManualPages()`：全ページを読む | manual_pages |
| src/lib/llm.ts | `generateAnswer()`：Claude の API を1回だけ呼ぶ。AI への指示は prompts/answer.md | － |
| src/lib/inquiries.ts | 質問と回答を記録する `saveInquiry()`、解決したかを記録する `saveFeedback()`、管理者用に読む `listInquiries()` など | inquiries |
| src/lib/emergency.ts | `detectEmergency()`：緊急の言葉を見分ける。ブラウザでも同じものを使う | － |
| src/lib/errors.ts | `apiError()`：エラーを決まった形で返す | － |
| src/schemas/ | 入力と、AI の回答の形を確かめる（Zod） | － |

### Workers の外

| 部品 | 役割 | 動く場所 | 関係するファイル |
|---|---|---|---|
| D1（tenant-portal-db） | buildings、sessions、login_attempts、manual_pages、faqs、inquiries の6つの表を持つ | D1 | migrations/、wrangler.jsonc |
| Claude の API | 渡されたマニュアルのページから、回答の文、緊急度、分類、根拠を作る | 外のサービス（Anthropic） | src/lib/llm.ts |
| GitHub と Workers Builds | main に push すると、本番に公開する | 外のサービス（GitHub）と Cloudflare | wrangler.jsonc、open-next.config.ts |
| 見本のデータを作る道具 | 3つのビルとマニュアルを D1 に入れる SQL と、管理者用のコードを変える SQL を作る | 開発する人のパソコン | scripts/seed.mts、scripts/admin-code.mts |

## 3. 質問して回答が出るまでの流れ

```mermaid
sequenceDiagram
  actor user as 入居者
  participant browser as ブラウザ（/ask）
  participant api as POST /api/ask
  participant feedback as POST /api/feedback
  participant d1 as D1
  participant claude as Claude の API

  user->>browser: 質問を書いて「送る」を押す
  Note over browser: detectEmergency()<br/>緊急の言葉があれば、すぐ電話番号を出す
  browser->>api: question と Cookie の sid
  Note over api: AskSchema で入力を確かめる
  api->>d1: getSession()：sessions と buildings を読む
  d1-->>api: ログインの id、ビルの id、名前、電話番号
  Note over api: maskPersonalInfo()<br/>個人情報を記号に置き換える
  api->>d1: searchManual()：そのビルの manual_pages を読む
  d1-->>api: 全ページ（この中から3つまで選ぶ）
  api->>claude: generateAnswer()：prompts/answer.md、ビルの名前と電話番号、選んだページ、伏せたあとの質問
  claude-->>api: AnswerSchema の形の回答（answer、urgency、category、source_page、sources）
  Note over api: detectEmergency()<br/>緊急の言葉があれば、urgency を high にする
  Note over api: 根拠をマニュアルと照らし合わせる<br/>根拠がなければ、決まった案内の文に置き換える
  api->>d1: saveInquiry()：inquiries に、伏せたままの質問と回答を足す
  d1-->>api: inquiries の id
  Note over api: restorePersonalInfo()<br/>回答の記号を元の値に戻す
  api-->>browser: 回答と X-Inquiry-Id
  Note over browser: urgency が high なら、emergencyNumbers() で<br/>110番、119番も出すかを決める
  browser-->>user: 回答と、根拠のページを出す

  opt 根拠のある回答で、ボタンを押したとき
    user->>browser: 「解決した」か「解決しなかった」を押す
    browser->>feedback: inquiry_id、resolved と Cookie の sid
    Note over feedback: FeedbackSchema で入力を確かめる
    feedback->>d1: getSession()：sessions と buildings を読む
    d1-->>feedback: ログインの id、ビルの id
    feedback->>d1: saveFeedback()：inquiries の resolved に書く
    d1-->>feedback: 自分の質問が見つかったか
    feedback-->>browser: 204（中身なし）
  end
```

POST /api/ask の途中でうまくいかないときは、次のようになります。

| 起きたこと | 返すもの | inquiries への記録 |
|---|---|---|
| 質問が空か、500文字より長い | 400 INVALID_QUESTION | しない |
| ログインしていないか、期限が切れた | 401 NOT_LOGGED_IN | しない |
| AI が使えないか、回答の形が読み取れない | 503 LLM_UNAVAILABLE | 質問だけを残す（answer は空） |
| 個人情報を伏せる処理に失敗した | 500 INTERNAL_ERROR（AI には送らない） | しない |
| D1 を読み書きできないなど、ほかの思わぬ失敗 | 500 INTERNAL_ERROR | 残らないことがある |

ブラウザは、15秒待っても回答が届かなければ待つのをやめ、管理センターの電話番号を案内します。サーバは、Claude の API を20秒まで待ちます。

「解決した」「解決しなかった」のボタンは、根拠のある回答（source_page が空でない）にだけ出ます。inquiry_id には、X-Inquiry-Id で受け取った番号を使います。管理者用の画面は、inquiries の記録を読んで一覧と解決率を出します。

## 4. 秘密の値とデータの置き場所

### 秘密の値と設定

| 名前 | 何に使うか | 手元 | 本番 |
|---|---|---|---|
| ANTHROPIC_API_KEY（秘密の値） | Claude の API を使うための鍵 | .dev.vars | Cloudflare の秘密の値（Secret） |
| SESSION_DAYS（設定） | ログインの期限の日数 | .dev.vars | 置いていない。ないときは、コードの決まりで1日になる |

- ANTHROPIC_API_KEY を読むのは、サーバで動く src/lib/llm.ts だけです。ブラウザには送りません。
- D1 は、鍵やパスワードを使わず、バインディング（DB）でつながります。
- .dev.vars は .gitignore に入っているので、GitHub には送られません。名前の見本は .dev.vars.example にあります。

### データ

| データ | 置き場所 | 守り方 |
|---|---|---|
| ログインのコード（入居者用、管理者用） | buildings の access_code_hash、admin_code_hash | そのままでは保存せず、ハッシュ（元に戻せない形に変えた文字）にする |
| ログインの目印 | ブラウザの Cookie の sid と、sessions の id | 画面のプログラムから読めない Cookie にする（HttpOnly）。期限を過ぎたら使えない |
| 質問と回答 | inquiries | 個人情報を伏せたあとの文だけを残す。決まりに当てはまらない名前などは、残ることがある |
| 記号と元の値の対応 | Workers のメモリ | 1回の質問の間だけ使い、保存しない |
| マニュアル | manual_pages | ログインしたビルの building_id で絞って読む |

手元の D1 は .wrangler/state の中にあり、本番の D1 とは別のものです。手元で入れたデータやコードは、本番には入りません。

## 5. これから
まだ作っていないので、上の図と表には入れていません。

- **よくある質問**：管理者による編集、入力中の候補、一覧のページ（[backlog.md](backlog.md) の 7〜9。faqs の表を使う見込み）
- **管理センターへの問い合わせ**：「解決しなかった」から、そのまま送れるようにする（backlog.md の 10）
- **プレビュー**：main 以外のブランチを、本番とは別の場所で試す。wrangler.jsonc の `previews` は、まだ空
- **質問の回数の上限**：429 TOO_MANY_REQUESTS は、取り決めだけがある（api.md）
- **ベクトル検索**：言葉が違っても、意味の近いページを探す方法。いまは、同じ言葉の数で選んでいる。作るかどうかは決めていない
