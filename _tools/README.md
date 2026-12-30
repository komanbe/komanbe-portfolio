# サイトの直し方

手で直すのは、次のファイルだけです。

- `index.html`（トップページ）
- `vrdtx/index.html`、`wardamagevr/index.html`、`oldphotovr/index.html`（プロジェクトの紹介ページ）
- `site.css`、`site.js`（全部のページに共通する見た目と動き）
- `_tools/profile.json`（検索エンジンに伝える肩書き、所属、受賞、SNS などのリンク）

直したら、次のコマンドを実行します。

```bash
node _tools/build.mjs
```

次のファイルがつくり直されるので、直したファイルと一緒にコミットします。どれも手では直しません。

- `en/` の英語のページ
- `sitemap.xml`、`llms.txt`、`_tools/dates.json`
- 各ページの `application/ld+json`（検索エンジンに伝える情報）

## 英語を直すとき

英語は日本語のページの `data-en` に書きます。画像の説明は `data-en-alt`、リンク先は `data-en-href` です。

## 肩書きや受賞を直すとき

`index.html` と `_tools/profile.json` の両方を直します。片方だけを直すと、コマンドが止まって、どちらにない語かを知らせます。

## 手元で見るとき

ファイルの場所を `/site.css` のように書いているので、`index.html` をそのまま開いても見た目が整いません。次のコマンドを実行して、http://localhost:8080 を開きます。

```bash
python3 -m http.server 8080
```
