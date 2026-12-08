# データベースの設計（下書き）

## この文書の読み方
- まず「あなたに確かめてほしいこと」と「テーブルの一覧」を読んでください。テーブルは、データを入れる表のことです。
- 「テーブルごとの列の表」は、列の名前と「何を入れるか」だけを見れば大丈夫です。
- 「細かい決まり」は Section 4.3 で学ぶので、今は読み飛ばしてかまいません。

## あなたに確かめてほしいこと
MVP のストーリーごとに、アプリが覚えておくものを並べました。足りないデータがないかを見てください。

| ストーリー | 覚えておくもの | テーブルと列 |
|---|---|---|
| 1 ログイン | ビルの名前、コード、電話番号 | buildings の name、access_code_hash、center_phone |
| 1 ログイン | どのビルの人がログインしているか、いつまで有効か（24時間） | sessions の building_id、expires_at |
| 1 ログイン | 同じ端末で何回つづけて間違えたか、いつまで止めるか（15分） | login_attempts の failed_count、locked_until |
| 2 ページを選ぶ | ビルごとのマニュアルの番号、題、本文 | manual_pages の building_id、page、title、content |
| 3 回答 | 質問と回答（伏せたあとの文）、根拠のページ番号 | inquiries の question、answer、source_page |
| 3 回答 | マニュアルの画面（/manual）に出す、全ページの番号、題、本文 | manual_pages の building_id、page、title、content（ストーリー2 と同じ。表は変えない） |
| 4 緊急 | 質問の緊急度と分類、電話番号 | inquiries の urgency、category と、buildings の center_phone |
| 5 解決したか | 「解決した」「解決しなかった」「押していない」のどれか | inquiries の resolved |

次の3つは、とくに見てほしいところです。
1. **端末の見分け方**：ブラウザごとに目印（ランダムな文字）を Cookie（ブラウザに残す小さなメモ）で渡し、それで数える案です。Cookie を消すと数え直しになります。IP アドレス（通信元の番号）で数えると、同じ会社の人がまとめて止まるおそれがあるので、避けました。
2. **根拠のページは1つだけ残す**：画面には2つ以上出せますが、記録に残すのは、いちばん関係の深い1ページです。
3. **110・119 は残さない**：質問の内容から、そのつど決めて表示します。

足りないものがあれば、テーブルか列を足すように頼んでください。

## テーブルの一覧
- **buildings**：ビルの名前、ログインのコード（ハッシュ。元に戻せない形に変えた文字）、管理センターの電話番号
- **sessions**：いまログインしている人が、どのビルの人で、いつまで使えるか
- **login_attempts**：どの端末が、つづけて何回コードを間違えたか
- **manual_pages**：ビルごとのマニュアルを、1ページずつ
- **faqs**：ビルごとのよくある質問と答え（MVP の画面では使わない。見本のデータが入る）
- **inquiries**：送られた質問、AI の回答、解決したかどうか

## テーブルごとの列の表

### buildings（ビル）
| 列の名前 | 何を入れるか | 例 |
|---|---|---|
| id | ビルを見分ける番号 | 1 |
| name | ビルの名前 | 有楽町Aビル |
| access_code_hash | ログインのコードをハッシュにしたもの | 64文字の英数字 |
| center_phone | 管理センターの電話番号 | 03-0000-0000 |
| admin_code_hash | 管理者用のコードをハッシュにしたもの。まだないビルは空（0002 で追加） | 64文字の英数字 |

### sessions（ログイン）
| 列の名前 | 何を入れるか | 例 |
|---|---|---|
| id | ログインを見分けるランダムな文字 | 3f2a9c…（当てられない長さ） |
| building_id | どのビルの人か（buildings の id） | 1 |
| created_at | ログインした日時 | 2026-12-07 01:00:00 |
| expires_at | 使えなくなる日時（ログインの24時間後） | 2026-12-08 01:00:00 |
| role | だれのログインか。tenant＝入居者、admin＝管理者（0002 で追加） | tenant |

### login_attempts（ログインの失敗）
| 列の名前 | 何を入れるか | 例 |
|---|---|---|
| id | 行を見分ける番号 | 1 |
| device_id | 端末（ブラウザ）を見分けるランダムな文字 | 8b1d7e… |
| failed_count | つづけて間違えた回数。成功したら 0 に戻す | 5 |
| locked_until | いつまでログインを止めるか。止めていなければ空 | 2026-12-07 01:15:00 |
| updated_at | 最後に書きかえた日時 | 2026-12-07 01:00:00 |

### manual_pages（マニュアルのページ）
| 列の名前 | 何を入れるか | 例 |
|---|---|---|
| id | 行を見分ける番号 | 1 |
| building_id | どのビルのものか（buildings の id） | 1 |
| page | ページ番号 | 3 |
| title | ページの題 | 空調時間 |
| content | ページの本文 | 土曜日 9:00〜15:00… |

### faqs（よくある質問）
| 列の名前 | 何を入れるか | 例 |
|---|---|---|
| id | 行を見分ける番号 | 1 |
| building_id | どのビルのものか（buildings の id） | 1 |
| category | 分類 | 空調 |
| question | 質問 | 土曜日も空調は使えますか？ |
| answer | 答え | 土曜日は 9:00〜15:00 です。 |
| views | 見られた回数（MVP では 0 のまま） | 0 |

### inquiries（質問と回答の記録）
| 列の名前 | 何を入れるか | 例 |
|---|---|---|
| id | 質問を見分ける番号 | 1 |
| building_id | どのビルの質問か（buildings の id） | 1 |
| session_id | どのログインから送られたか（sessions の id） | 3f2a9c… |
| question | 個人情報を伏せたあとの質問 | [部屋番号1]の空調が止まりました |
| answer | 記号を元の値に戻す前の回答。作れなかったときは空 | 土曜日は 9:00〜15:00 です。 |
| urgency | 緊急度。high＝緊急、medium＝急ぎ、low＝どちらでもない | low |
| category | 質問の分類（値は ai-design で決める） | 空調 |
| source_page | 根拠のページ番号。根拠がなければ空 | 3 |
| resolved | 1＝解決した、0＝解決しなかった、空＝押していない | 1 |
| created_at | 質問した日時 | 2026-12-07 01:05:00 |

## 表どうしの関係
線は「1つのビルに、たくさんの質問がある」のような関係です。login_attempts は、ログインの前でビルが分からないため、どこにもつながりません。

```mermaid
erDiagram
  buildings ||--o{ sessions : "ログインする"
  buildings ||--o{ manual_pages : "マニュアルを持つ"
  buildings ||--o{ faqs : "よくある質問を持つ"
  buildings ||--o{ inquiries : "質問が届く"
  sessions |o--o{ inquiries : "質問を送る"
  login_attempts {
    INTEGER id
    TEXT device_id
  }
```

## 細かい決まり（今は読まなくてよい）
- **型**：番号、回数、resolved は INTEGER（整数）、ほかは TEXT（文字）。sessions.id と login_attempts.device_id も TEXT
- **主キー（1行を見分ける列）**：どの表も id
- **NULL（空）を許す列**：center_phone、admin_code_hash、locked_until、session_id、answer、urgency、category、source_page、resolved。ほかは必ず入れる
- **既定の値（書かないときに入る値）**：created_at と updated_at は今の日時、failed_count と views は 0
- **制約（入れてよい値の決まり）**：access_code_hash、admin_code_hash、device_id は、同じ値を2つ入れない。role は tenant・admin だけ。urgency は high・medium・low だけ、resolved は 0・1 だけ（どちらも空は可）
- **外部キー（ほかの表の行を指す列）**：building_id は buildings の id、session_id は sessions の id。ログインの行を消すと session_id は空になり、質問は残る
- **索引（速く探すための目次）**：sessions、manual_pages、faqs、inquiries の building_id と、inquiries の session_id
- **マニュアルの画面の読み方**：`SELECT page, title, content FROM manual_pages WHERE building_id = ? ORDER BY page`。building_id の索引がもうあるので、新しい列も索引もいらない（この画面のためのマイグレーションは作らない）
- **日時**：UTC（日本時間の9時間前）で `YYYY-MM-DD HH:MM:SS` の形にそろえる。形が違うと、期限を正しくくらべられない
- **質問の状態**（2026-12-08 決定）：列には入れず、読むときに決める。上から順に、最初に当てはまるもの
  1. 緊急：urgency が high（ボタンが押されていても緊急）
  2. 解決した：resolved が 1
  3. 解決しなかった：resolved が 0
  4. 該当なし：answer があり、source_page が空（マニュアルに根拠がない。ガス・電気・消防設備の操作を断ったものも入る）
  5. 未回答：残り（ボタンが押されていないか、AI が回答を作れなかった）
- **解決率**（2026-12-08 変更）：「解決した」÷（「解決した」＋「解決しなかった」＋「該当なし」）。緊急と未回答は数えない。分母が0なら「—」
- **個人情報**：inquiries の question と answer に入るおそれがある。伏せたあとの文だけを入れ、元の値との対応表は保存しない（docs/masking.md 4章・7章）。伏せきれない名前などが残ることはあるので、ほかのビルには見せない
- **コード**：そのまま保存せず、SHA-256 のハッシュにして access_code_hash に入れる

## 設計の理由（書きたければ）
書き残しておきたいことがあれば書く（書かなくてもよい）。

