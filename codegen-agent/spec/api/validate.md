# Validate

引数の必須チェックを行うユーティリティ。既存プロジェクトに実在するメソッドのみを記載する。

| シグネチャ | 説明 |
| --- | --- |
| `public static void requireNonBlank(String value, String name)` | 必須チェックを行い、未設定なら IllegalArgumentException を投げる |
