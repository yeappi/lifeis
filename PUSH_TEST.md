# LIFEBOOK Web Push 実験版

公開版とは異なる HTTPS オリジンで、Tailscale Serve を使って個人用の実験を行う。既存セーブは別オリジンに残る。必要ならゲームの書き出し／読み込みでコピーする。一般公開はしない（Funnel 不使用）。

## LIFEBOOK (SSH)

```bash
mkdir -p ~/apps
cd ~/apps
git clone -b feat/lifebook-web-push https://github.com/yeappi/lifeis.git omaecchi-push
cd omaecchi-push
# 実際の Tailscale HTTPS ホスト名に置き換える
printf 'PUBLIC_ORIGIN=https://YOUR-HOST.ts.net:10000\n' > .env
sudo docker compose -f compose.push.yml up -d --build
sudo tailscale serve --bg --https=10000 http://127.0.0.1:9081
sudo tailscale serve status
```

iPhone を同じ tailnet に接続し、Safari で実験 URL を開いてホーム画面に追加。追加したアプリの「せってい」→「通知の実験」で許可し、即時と1分後を試す。通知を受け取るだけなら通常は Tailscale の接続は不要だが、通知からゲームを開くには必要。

鍵・予約は Docker の named volume に保存される。再起動では消えない。5分を超えて遅延した予約は破棄し、送信失敗時の再試行はしない。配信成功の表示はプッシュサービスの受付を意味し、端末での受信を保証しない。ゲーム状態連動・公開版連携・本格的な認証や配信管理は次段階。tailnet のアクセス制御を信頼境界とし、登録端末にだけ許可すること。秘密鍵や購読情報を公開リポジトリに保存しない。

停止: `sudo tailscale serve --https=10000 off`、`sudo docker compose -f compose.push.yml down`（-v は付けない）。
