# 追加の宝探しサイト（仮テンプレート）

## 公開ページ

3つのページは既存GitHub Pagesサイトの中に、互いに独立したページとして追加しています。

- サイト1: https://reefspark111.github.io/school-treasure-hunt/extra-sites/site-1/
- サイト2: https://reefspark111.github.io/school-treasure-hunt/extra-sites/site-2/
- サイト3: https://reefspark111.github.io/school-treasure-hunt/extra-sites/site-3/

※現時点では同じGitHubリポジトリ・同じPagesデプロイ配下です。別々のGitHub Pagesプロジェクト（別リポジトリ）に完全分離するには、GitHub上で新しいリポジトリを3つ作成する必要があります。現在のGitHub接続では新規リポジトリ作成ができないため、ページURLを分ける形で先に仮設しています。既存のトップページ、謎解き、ミニゲームのファイルは変更していません。

## 後から変更するファイル

各サイトのフォルダ内にある `config.js` を編集します。

- `siteTitle`: サイト名
- `questionText`: 問題文
- `questionImage`: 問題画像のパス
- `successImage`: 正解後の画像のパス
- `successMessage`: 正解後のメッセージ
- `answerApiUrl`: 正解判定WorkerのURL

画像は各フォルダに `images` フォルダを作り、次の名前で追加します。

- `images/question.webp`
- `images/success.webp`

PNG/JPG等を使う場合は、画像の拡張子に合わせて `config.js` のパスも変更してください。画像がまだない間は案内用の枠が表示されます。

## 正解判定について

正解はブラウザ側の `config.js` や `app.js` に保存していません。入力された回答をCloudflare Workerに送信し、WorkerのSecretに保存された正解と照合する設計です。

Workerのコードは `extra-sites/answer-server/worker.js` です。Cloudflare Workersに新しいWorker（例: `extra-treasure-answer-checker`）としてデプロイし、次のSecretを設定してください。

- `ANSWER_SITE_1`: サイト1の正解
- `ANSWER_SITE_2`: サイト2の正解
- `ANSWER_SITE_3`: サイト3の正解

仮動作確認では、各Secretに `仮の答え` を設定できます。後で本当の答えに入れ替えてください。SecretはGitHubの公開ファイルやブラウザのJavaScriptに書かないでください。

デプロイ後に発行されたWorkerのURLを、3つの `config.js` の `answerApiUrl` に同じものを設定します。URLは通常 `https://<worker名>.<アカウントサブドメイン>.workers.dev/check` の形です。

Workerは `https://reefspark111.github.io` からのアクセスを許可しています。別の独自ドメインに移す場合はWorkerの `ALLOWED_ORIGINS` も更新してください。

## 現時点の制限

ページの仮テンプレートとWorkerコードはリポジトリに追加しましたが、CloudflareアカウントへWorkerをデプロイしたりSecretを設定したりする操作は、このGitHub接続からは実行できません。その設定が終わるまでは、回答欄は表示されますが正誤判定は利用できません。未設定のままブラウザ内で正解判定する代替処理はありません。


## 4つ目のページ

- サイト4: https://reefspark111.github.io/school-treasure-hunt/extra-sites/site-4/

サイト4は回答フォームを使わず、「あなたズルしてますね!」というメッセージだけを同じデザインで表示します。


## アクセス数・正解人数の集計（GoatCounter）

追加4ページにGoatCounterを設定しています。集計先は既存の `https://reefspark111.goatcounter.com/` です。

GoatCounterの管理画面のPages（Filter paths）で、次のページパス・イベント名を検索してください。

| 確認したい数 | 検索するパス／イベント名 |
|---|---|
| サイト4に到達したブラウザ数の目安 | `site-4-reached` |
| サイト1で正解したブラウザ数の目安 | `site-1-correct` |
| サイト2で正解したブラウザ数の目安 | `site-2-correct` |
| サイト3で正解したブラウザ数の目安 | `site-3-correct` |

通常のページ訪問も、次のパスで記録されます。

- `/extra-sites/site-1/`
- `/extra-sites/site-2/`
- `/extra-sites/site-3/`
- `/extra-sites/site-4/`

各イベントは同じブラウザからは初回だけ送信するよう、ブラウザ内にイベント別の記録フラグを保存します。名前、入力した答え、メールアドレスなどは解析に送信しません。

この数は厳密な実人数ではなく、ブラウザ単位の目安です。同じ端末を複数人で使うと1人分にまとまる場合があり、別端末やブラウザを使ったり、サイトデータを消去したりすると複数回として数えられる場合があります。
