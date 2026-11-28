---
title: ベース変数定義
# 全機能 md（spec/feature/*.md）・設計 md・prompt に共通で渡される初期値。
# 優先順位: CLI の --var > 機能 md 側の定義 > このファイル。
# outputDir / outputFile は予約キー（変数表には入らない）。空なら設定ファイルの既定ルートを使用。
outputDir:
outputFile:
applicationId: app
entityName: Entity
packageName: com.walk_nie.bizgen.generated
---

# ベース変数

このファイルは生成時に必ず読み込まれ、機能描写 md の front matter を解決する際の初期値になる。
機能 md 側で同じキーが定義されていれば機能 md の値が優先され、CLI の `--var key=value` / `--var.key=value` が最優先で上書きする。

- `applicationId`: アプリケーション識別子。機能 md で上書きすること。
- `entityName`: 対象エンティティ名。大驼峰などの命名スタイル指定付きで参照できる。
- `packageName`: パッケージ名の既定値。機能 md の `targetFile` や命名規約に合わせて上書きすること。
- `outputDir` / `outputFile`: 生成物の保存位置。設定ファイルの出力ルートからの相対パスだけを指定できる。
