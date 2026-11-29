---
title: 受注と顧客の結合検索（機能 md 6 ステップ）
generate: sql
sqltype: select
tables: 受注,顧客
fields:
  - 受注.受注ID
  - 受注.受注日
  - 顧客.顧客名
outputDir: sample
outputFile: order-select-md.sql
# Block scalar で SQL 雛形を複数行書ける。日本語の表名・項目名と {{変数}} を使う。
sqlShape: |
  SELECT {{受注ID}}, {{受注日}}, {{顧客名}} FROM {{受注}}
  INNER JOIN {{顧客}} ON {{受注}}.顧客ID = {{顧客}}.顧客ID
  WHERE {{受注ID}} = {{orderId}} AND {{受注日}} = {{orderDate}}
---

# 受注と顧客の結合検索（機能 md 6 ステップ）

`sql-md-gen --feature sample-order-select-sql-md` の入力例。
STEP2 では上の SQL 雛形だけがモデルへ渡され、STEP3 で `spec/schema` 配下（サブディレクトリを含む）から
使用表の構造だけが読まれる。変数は列型へ変換される。

- `{{受注ID}}` → `/*orderId*/9;`（数値型）
- `{{受注日}}` → `/*orderDate*/CURREN_DATE;`（日付型）
- `{{顧客名}}` → `/*customerName*/'xx';`（文字型）
- `{{更新日時}}` → `/*updateTimestamp*/CURREN_TIMESTAMP;`（日時型）

削除済みの受注は対象外とし、受注日の降順で並べること。
