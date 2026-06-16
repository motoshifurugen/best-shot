# Best Shot

たくさんの写真から「**最高の一枚**」をトーナメント形式で決める、モバイルファーストの写真トーナメント Web アプリ。

1. 写真を取り込む（フォルダから選抜）
2. 1 対 1 の勝ち抜き戦（no.1 vs no.2 から順番に、ワンクリック / タップで勝者を決定）
3. 優勝した 1 枚が「最高の一枚」
4. ベスト 8 を元画質のままダウンロード（ZIP / 個別）

> **画像はリポジトリで管理しません。** 写真データ・生成サムネイル・共有トークンはすべて Git 管理外です（プライバシーとサイズのため）。各自の環境で用意します（下記セットアップ参照）。

---

## 技術スタック

- **Next.js 14**（App Router）/ **React 18** / **TypeScript**
- スタイル: プレーン CSS（`app/globals.css`、CSS カスタムプロパティでトークン管理 / ダークギャラリー）
- **sharp** — サムネイル生成（ビルドスクリプト）
- **JSZip** — ベスト 8 の ZIP ダウンロード（ブラウザ内）
- **Vitest** — トーナメントロジックのユニットテスト

完全にクライアントサイドで動作し、画像はアプリ自身が配信します（外部アップロードなし）。

---

## アーキテクチャ

```
app/
  layout.tsx                  ルートレイアウト / viewport・PWA メタ
  page.tsx                    フェーズ管理（選抜 → 試合 → 結果）と localStorage 永続化
  globals.css                 モバイルファーストのスタイル（トークンは :root に集約）
  api/original/[...path]/      原寸画像の配信（data/originals から / パストラバーサル対策あり）
components/
  Picker.tsx                  フェーズ1: フォルダ別に写真を選抜
  Tournament.tsx              フェーズ2: 勝ち抜き戦（タップ / ←→キー、1手戻す、進捗・残り試合数）
  Result.tsx                  フェーズ3: 優勝表示 + ベスト8ランキング + ダウンロード
  ProgressBar.tsx
lib/
  bracket.ts                  トーナメントの純粋ロジック（テスト対象）
  bracket.test.ts             Vitest テスト
  storage.ts                  localStorage 永続化（SSR セーフ）
  types.ts / urls.ts          型・URL ヘルパー
scripts/
  fetch-nextcloud.py          Nextcloud 公開共有から画像を取得（任意）
  build-assets.mjs            サムネイル生成 + manifest.json 出力
public/
  app.webmanifest             ホーム画面追加用の最小 PWA マニフェスト
  thumbs/ , manifest.json     ← 生成物（Git 管理外）
data/
  originals/                  ← 元画像（Git 管理外）
```

**画像の流れ**

- `data/originals/<フォルダ>/<ファイル>.jpg` … 元画像（管理外）
- `npm run assets` で `public/thumbs/**.webp`（長辺 400px）と `public/manifest.json` を生成
- 選抜画面は**サムネイルのみ**を読み込む（軽量）。試合・結果・ダウンロードは `/api/original/...` から**原寸**を配信（選抜後は少数なので高画質でも軽い）

---

## セットアップ

### 1. 依存をインストール

```bash
npm install
```

### 2. 画像を用意する（いずれか）

**A. 自分の画像を使う（最も簡単）**
`data/originals/` 配下に、フォルダ分けして JPG を置くだけ。

```
data/originals/
  グループA/ photo1.jpg, photo2.jpg, ...
  グループB/ ...
```

**B. Nextcloud 公開共有から取得する**
`.env.example` を `.env` にコピーして値を設定（`.env` は Git 管理外）。

```bash
cp .env.example .env   # NC_HOST / NC_SHARE_TOKEN / NC_ROOT_PATH を編集
set -a && . ./.env && set +a
python3 scripts/fetch-nextcloud.py   # data/originals/ にミラー（再実行で取りこぼし回収）
```

| 環境変数 | 説明 |
|---|---|
| `NC_HOST` | Nextcloud ホストの URL（末尾スラッシュなし） |
| `NC_SHARE_TOKEN` | 公開共有リンク `/s/` の後ろのトークン（**パスワード相当・絶対にコミットしない**） |
| `NC_ROOT_PATH` | 共有内のダウンロード対象サブフォルダ（全体なら `/`） |

### 3. サムネイル + マニフェストを生成

```bash
npm run assets   # 差分のみ・再実行可。data/originals を走査して public/thumbs と manifest.json を作る
```

### 4. 起動

```bash
npm run dev                      # 開発サーバー（http://localhost:3000）
# 本番:
npm run build && npm run start
```

**スマホから使う場合**（同一 LAN）: `npm run start -- -H 0.0.0.0` で起動し、`http://<このマシンのLAN IP>:3000` をスマホで開く。
ホーム画面に追加すると、ダークテーマのアプリ風に起動できます。

> ⚠️ **公開しない前提のアプリです。** 人物写真などを扱う場合、被写体・撮影者の権利に配慮し、インターネットには公開せず LAN / ローカルでのみ利用してください。

---

## スクリプト

| コマンド | 内容 |
|---|---|
| `npm run dev` | 開発サーバー |
| `npm run build` | 本番ビルド |
| `npm run start` | 本番サーバー |
| `npm run assets` | サムネイル生成 + `manifest.json` 出力 |
| `npm run test` | Vitest（トーナメントロジック） |

---

## トーナメントの仕組み

`lib/bracket.ts`（純粋関数・テスト済み）。

- **逐次の単一勝ち抜き戦**（シードしない）。1 回戦は入力順にペア: (no.1 × no.2)(no.3 × no.4)…
- 枚数が 2 の累乗でない場合、**末尾の選手に bye（不戦勝）**を割り当て、「第 1 試合 = no.1 × no.2」を常に保つ
- 総試合数は常に **N − 1**
- 各試合の決着はワンクリック / タップ、`1手戻す` で取り消し可。進行状況は localStorage に保存しリロードで再開
- **ベスト 8 = 準々決勝進出の 8 名**（優勝 / 準優勝 / ベスト4×2 / ベスト8×4）。敗退ラウンドが遅いほど上位、同ラウンドは入力順でタイブレーク

---

## テスト

```bash
npm run test
```

ブラケット生成・bye 配置・総試合数（N−1）・ランキング / ベスト8・undo・ラベル等を網羅。
