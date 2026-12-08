# おまえっち通知実験 — Vercel + LIFEBOOK

既存の公開 PWA を使用。Vercel API が Supabase に予約を保存し、LIFEBOOK が15秒おきに取得・配信する。LIFEBOOK への受信ポートは不要。利用者の Tailscale も不要。

## 設定
1. 選択した Supabase プロジェクトの SQL Editor で push-server/setup.sql を実行。既存テーブルは変更しない。service_role のみアクセス可能。
2. LIFEBOOK の既存実験版を停止し、Tailscale の10000番 Serve だけ解除。Git pull 後、Docker Compose でビルド。既存 push_data ボリュームは保持する。
3. `sudo docker compose -f compose.push.yml run --rm --no-deps omaecchi-push node push-server/worker.cjs --key` で公開 VAPID 鍵を表示。
4. Vercel プロジェクト lifeis の環境変数を設定する。PUSH_DB_URL (Supabase URL)、PUSH_DB_SERVICE_KEY (legacy service_role JWT)、PUSH_PUBLIC_KEY (手順3)、PUSH_TEST_TOKEN (個人テスト用の十分長いランダム文字列)、PUSH_WORKER_TOKEN (別の十分長いランダム文字列)、PUSH_ALLOWED_ORIGINS (利用する公開URL、必要ならカンマ区切りでプレビューURLも)。秘密はチャットやGitHubに載せない。
5. LIFEBOOK の .env に PUSH_API_URL (公開URL + /api/push) と PUSH_WORKER_TOKEN (Vercelと同じ値) を設定し、`sudo docker compose -f compose.push.yml up -d --build`。
6. Vercel で対象ブランチをデプロイ。iPhoneの公開 PWA の設定→通知の実験で個人テストコードを入力し、許可→即時／1分後を試す。プレビュー保護が有効なら認証設定を確認してからテストする。

予約は DB に永続化するが、取得後の障害時には再送しない（実験用 at-most-once）。5分以上遅れた予約は破棄。取消は取得前のみ。即時通知は通常15秒以内＋配送遅延。1日以上更新されない登録は次回予約時に削除。テスト用コードで保護し、ゲームデータは送信しない。公開機能への移行時には利用者ごとの認証、同意解除、再送、監視とレート制限を強化する。

Supabase の service_role JWT は Vercel のサーバー側だけに保持。LIFEBOOK は専用 worker token のみ使用する。公開 VAPID 鍵は公開可、秘密鍵は Docker volume のみ。環境変数を変更したら Vercel を再デプロイする。
