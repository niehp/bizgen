# ProcedureKicker biz job 設定・導入手順

## 1. 構成概要

ProcedureKicker を biz job 框架の 1 job として動かすための設定一式。
**設定値・Logic・BLogic は properties ファイルを使わず、すべて dicon に定義する**
（framework の `biz-batch-service.dicon` と同じ流儀）。

**コンポーネント参照は Java 側の `@Resource` フィールド注入**（framework の
`BizJobSchedulerManagerImpl` と同じ流儀）。dicon の `<property>` にはリテラル設定のみを書き、
コンポーネント参照は書かない。`@Resource` の `name` とフィールド名は dicon の
`component name` と一致させており、按名・按类型のどちらの解決でも成立する。

| ファイル | 役割 |
|---|---|
| `../src/main/java/com/biz_integral/biz/p01vega/application/web/procedureKicker/ProcedureKickerJob.java` | `BatchSupport` 実装本体 |
| `biz-p01vega.dicon` | 全コンポーネント定義（設定値・Logic チェーン・BLogic・job） |
| `job-definition.sql` | `BIZ_JOB_CONFIG` / `BIZ_JOB_CONFIG_PARAMETER` の登録サンプル |
| `fms-p01vega-messages_ja.properties` | biz 規約メッセージ（日本語リソース / `E.W.I.FMS.P01VEGA.xxxx`） |
| `core/message/MessageCodes.java` | メッセージコード定数（`E/W/I.FMS.P01VEGA.0000` からレベル別 4 桁連番）+ レベル判定 |
| `core/logging/LogCategories.java` | log4j.properties（fms_p01vega.xml）定義の 6 カテゴリ名を集約した定数クラス |
| `core/logging/MonitorLogger.java` | biz 規約の監視ログ出力（VEGA2 `monitoringLog` + `errorLog` 2 チャネル / `BizLogger` / `LogCategories` のカテゴリ / `LogLevel`） |
| `core/support/BLogicResultHandler.java` | 結果ハンドラ（VEGA2 `StandardBLogicResultHandler` / `VEGA2BLogicResultHandler` の ReturnCode 4 分派） |
| `core/support/ExitCodeResolver.java` | 終了コード二次判定（VEGA2 `VEGA2TerasolunaLogger` の warnFlg 昇格 + 3 段階監視ログ） |
| `domain/logic/procedureKicker/*.java` | Logic インターフェース（`ProcedureKickerBLogic` / `ProcedureKickerPreLogic02` / `ProcedureKickerPreLogic03`） |
| `domain/logic/procedureKicker/impl/*Impl.java` | 上記 Logic の実装（`ProcedureKickerBLogicImpl` / `ProcedureKickerPreLogic02Impl` / `ProcedureKickerPreLogic03Impl`） |

Logic は biz フレームワークの規約に従い、**インターフェース（`logic` パッケージ）と
実装（`logic.impl` パッケージ）を分離**する。dicon の `<component class>` には Impl を指定し、
呼び出し側は `@Resource` でインターフェース型を受け取る（framework の
`BizJobSchedulerManager` / `BizJobSchedulerManagerImpl` と同じ流儀）。

削除したもの：`procedurekicker.properties`、`core/AppConfig.java`、
`core/JdbcConnectionProvider.java`
（設定は dicon の `<property>` へ、Logic のリフレクション生成は `<initMethod>` へ、
DB 接続・トランザクションは framework の `jdbcManager` へ移行）。

## 2. コンポーネント登録

`biz-p01vega.dicon` を framework の既存 dicon から include する。

```xml
<include path="biz-p01vega.dicon" />
```

`BizJobImplementorDelegateImpl#getComponent()` は job 定義の `componentClassName`
（`com.biz_integral.biz.p01vega.application.web.procedureKicker.ProcedureKickerJob`）を使って
`SingletonS2Container.getComponent(Class)` でインスタンスを取得する。

dicon では job とその依存を明示的に定義する。`@BizContext` による自動スキャンは
使用しない（同一 class の二重登録を避け、按类取得を確実にするため）。

### dicon の構成

| コンポーネント | 設定内容 |
|---|---|
| `vegaExitCode` | 6 種類の framework 終了コード（0/4/8/12/100/200、旧 `exitCode.*`） |
| `exitCodeResolver` | 終了コード二次判定。しきい値 `warn`/`appError` は SP 判定と同目盛り（100/300）で `vegaExitCode` とは 2 系併存 |
| `vegaMessages` | メッセージリソース名（旧 `message.resource`）+ `initialize` |
| `monitorLogger` | 監視ログ出力。`monitoringCategory`（既定 `jp.co.jsol.vega2.logging.monitoring`）+ `jp.co.jsol.vega2.logger.MonitorLogger` の 2 チャネル `BizLogger`。`warn` / `appError` は 3 段階判定のしきい値 |
| （framework 提供）`jdbcManager` | DB 接続・トランザクション。`biz-persistence-service.dicon` が登録。業務 dicon には定義しない（`@Resource(name="jdbcManager")` で注入） |
| `procedureKickerBLogic` | SP テンプレート・しきい値（旧 `procedure.sql` / `returnCd.*`）。Impl = `com.biz_integral.biz.p01vega.domain.logic.procedureKicker.impl.ProcedureKickerBLogicImpl` |
| `batchStatusMapper` | returnCd 判定しきい値 |
| `procedureKickerPreLogic02` | 既定 spName + 引数解析（-n / -nCancel / -po）。Impl = `com.biz_integral.biz.p01vega.domain.logic.procedureKicker.impl.ProcedureKickerPreLogic02Impl` |
| `procedureKickerPreLogic03` | パラメータ検証。Impl = `com.biz_integral.biz.p01vega.domain.logic.procedureKicker.impl.ProcedureKickerPreLogic03Impl` |
| `preProcessor` | 上記 2 Logic を `<initMethod name="addLogic">` で順序注入 |
| `postProcessor` | 後処理の拡張ポイント（既定 Logic は削除済み、空チェーン） |
| `procedureKickerJob` | 依存 6 個（`preProcessor` / `postProcessor` / `procedureKickerBLogic` / `batchStatusMapper` / `exitCodeResolver` / `monitorLogger`）を `@Resource` で注入（dicon 側に属性なし） |

### 監視ログ（VEGA2 の `monitoringLog` + `errorLog` 2 チャネル）

VEGA2 の各 logger が保持していた 2 つの `Log` を、biz 規約の
`com.biz_integral.foundation.core.logging.BizLogger` で再現した。

カテゴリ名は `log4j.properties`（→ `src/main/conf/log/fms_p01vega.xml`）の定義と
**完全一致**させる。`BizLoggerFactory.getLogger(String)` は文字列をそのまま
`org.slf4j.LoggerFactory.getLogger(name)` へ渡すため、設定側の `<logger name="...">` と
同じ名前を使うことで、そこで指定した appender / level が実際に適用される
（biz フレームワークのログ実装は slf4j + logback であり、log4j 1.x ではない）。
全カテゴリ定数は `core/logging/LogCategories` に集約している。

| チャネル | VEGA2 相当 | カテゴリ（`LogCategories` 定数） | 設定の出力先 |
|---|---|---|---|
| monitoringLog | `LogFactory.getLog("jp.co.jsol.vega2.logging.monitoring")` | `MONITORING` = **`jp.co.jsol.vega2.logging.monitoring`**（dicon の `monitoringCategory` で変更可） | `monitoringLog` appender → `../logs/monitoring.log` |
| errorLog | `LogFactory.getLog(VEGA2XxxLogger.class)` | `VEGA2_LOGGER_PREFIX + ".MonitorLogger"` = `jp.co.jsol.vega2.logger.MonitorLogger`（`jp.co.jsol.vega2` 配下） | `jp.co.jsol.vega2=INFO, debugLog` を継承 → `../logs/vega.log` |

`LogCategories` では上記 2 つに加え、設定ファイルに定義されている
`org.seasar.framework.container`（framework 側）、`jp.co.jsol.vega2.logging.appsconsole`、
`jp.co.jsol.vega2.logging.checkpoint`（既定コメントアウト）、
`jp.co.jsol.vega2sample.MTB0000` も定数として定義している
（ProcedureKicker 本体は monitoringLog / errorLog のみを使用）。

- 出力クラス: `core/logging/MonitorLogger`（`@Resource(name="monitorLogger")` で注入）。
  両チャネルを門面（facade）として保持し、既存の `log/logResult/logStart/logEnd/logError` は監視側へ、
  `debug/warn/error` は診断側へ振り分ける。呼び出し側のシグネチャは従来どおり。
- レベル判定: メッセージコード先頭文字 `I/W/E` → biz の `LogLevel.INFO/WARN/ERROR`
  （規約外は保守的に `ERROR`）。出力前に `BizLogger#isLoggable` でガードする。
- 本文: `vegaMessages`（`fms-p01vega-messages_ja.properties`）で解決するため、
  framework 側のメッセージ登録は不要。形式は VEGA2 に合わせ `[<code>] <message>`。
- 監視ポイント（monitoringLog）:
  - `ProcedureKickerJob` 開始 → `I.FMS.P01VEGA.0005`（VEGA2 `VEGA9901` 相当）
  - `ProcedureKickerJob` が `RuntimeException` を捕捉 → `E.FMS.P01VEGA.0013`
    （VEGA2 `VEGA9923` 相当。errorLog にスタック付き、monitoringLog に本文。再投げして framework が ERROR/FATAL を決定）
  - `ProcedureKickerBLogicImpl#execute` 開始 → `I.FMS.P01VEGA.0002`
  - 同上 正常終了 → `I.FMS.P01VEGA.0003`（returnCode / exitCode を付与）
  - SP が msgCd を返さなかった場合 → `W.FMS.P01VEGA.0002`
  - `ProcedureKickerJob` が受け取った `BLogicResult` のメッセージはすべて
    `MonitorLogger#logResult` でレベル別に出力する。
  - 終了コード二次判定 → `ExitCodeResolver` が確定した exitCode を
    `MonitorLogger#logJobEnd` へ渡し、3 段階で出力（VEGA2 `VEGA9981/9982/9983` 相当）。
    しきい値 `warn=100` / `appError=300` は dicon の `monitorLogger` に設定。

### exitCode と状態の変換（VEGA2 移植）

VEGA2 反コンパイルソースの変換チェーンを、biz フレームワークの契約に合わせて移植した。
4 段階のうち ①〜③ を業務側で再現し、④ は framework に委譲する。

| 段 | VEGA2 | biz_p01vega |
|---|---|---|
| ① SP `returnCd` → `ReturnCode` + `jobExitCode` | `ProcedureKickerBLogic` の 4 段階判定（exitCode = returnCd そのまま） | `ProcedureKickerBLogicImpl#classify`（同じ 4 段階）。SQL 文法エラーは SP 目盛りの `returnCdAppError=300` |
| ② `ReturnCode` → `JobStatus.State` / exitCode | `StandardBLogicResultHandler` + `VEGA2BLogicResultHandler#processErrorContinue`（キモで exitCode 書込） | `BLogicResultHandler#handle`（4 分派。`NORMAL_CONTINUE` は State/exitCode 不変、`ERROR_CONTINUE` は exitCode 書込） |
| ③ exitCode 二次判定 + 3 段階監視ログ | `VEGA2TerasolunaLogger#afterReturningExecuteAdvice`（warnFlg 昇格 + しきい値区分け + BFTL1010 更新） | `ExitCodeResolver#resolve`（warnFlg 昇格構造を保持、確定値を `MonitorLogger#logJobEnd` へ委譲して 3 段階ログ）。**BFTL1010 更新は省略** |
| ④ プロセス終了コード | `JobStarter` が `System.exit(jobExitCode)` | framework が `BatchStatus` から commit/rollback と終了コードを決定（**`System.exit` はしない**） |

**しきい値の 2 系併存**: VEGA2 では `exitCodeMap` の `ENDING_WITH_WARN`/`ENDING_WITH_APP_ERROR`
が `${vega2.exit.warn}`/`${vega2.exit.app_error}`（SP 判定と同じ値）だったため 1 系で整合していた。
biz 側は `vegaExitCode`（framework 終了コード 0/4/8/12/100/200）を保持しつつ、
`ExitCodeResolver` に SP 判定と同目盛りの `warn=100`/`appError=300` を個別設定する（2 系併存）。
このため SQL 文法エラーの exitCode も framework コード 8 ではなく SP 目盛り 300 を用い、
二次判定での ERROR 段階分けが正しく働くようにしている。

`DefaultPostLogic`（旧 `defaultPostLogic`）は削除した。この Logic は
`NORMAL_CONTINUE + ENDING_NORMALLY` を返すだけの空の後処理で、`ProcedureKickerJob` は
SP の returnCd から既に `BatchStatus` を確定させており、後処理の戻り値は
ログ出力にしか使われない（状態判定には影響しない）ため、存在する意味が無かった。
`postProcessor` コンポーネント自体は設定型の拡張ポイントとして残しており、
後処理が必要になれば Logic + Impl を追加して `addLogic` を足すだけでよい。

`@Resource` の注入先（すべて dicon の component name と同名）：

| 注入先 | `@Resource(name=...)` |
|---|---|
| `ProcedureKickerJob` | `preProcessor` / `postProcessor` / `procedureKickerBLogic` / `batchStatusMapper` / `exitCodeResolver` / `monitorLogger` |
| `ProcedureKickerBLogicImpl` | `jdbcManager` / `vegaMessages` / `monitorLogger` |
| `ExitCodeResolver` | `monitorLogger` |
| `MonitorLogger` | `vegaMessages` |
| `ProcedureKickerPreLogic02Impl` | `vegaExitCode` / `vegaOptionDao` |
| `ProcedureKickerPreLogic03Impl` | `vegaExitCode` |
| `VegaOptionDao` | `jdbcManager` |

Logic チェーンの追加記法は framework の `InterceptorChain#add` と同じ：

```xml
<component name="preProcessor" class="com.biz_integral.biz.p01vega.core.support.SupportProcessor">
  <initMethod name="addLogic"><arg>procedureKickerPreLogic02</arg></initMethod>
  <initMethod name="addLogic"><arg>procedureKickerPreLogic03</arg></initMethod>
</component>
```

Logic を差し替えたい場合は dicon の `<arg>` を変更するだけで、
Java コードや properties の修正は不要。

## 3. job 定義の登録

`job-definition.sql` を実行して job 定義を作る。ポイント：

- `COMPONENT_CLASS_NAME` = `com.biz_integral.biz.p01vega.application.web.procedureKicker.ProcedureKickerJob`
- 必須パラメータ `spName`（呼び出すプロシージャ名）
- 任意パラメータ `sysId` / `jobnetId` / `jobId`（SP の IN 引数。未指定なら既定値）

jobnet 側からは `companyCd` と `jobCd`（例: `PROCEDURE_KICKER`）でこの job を呼び出す。
framework が `companyCd` / `jobCd` を `JobSchedulerContext` パラメータから読み、`
JobConfigManager` が定義を引き当てる（未指定なら `BizMainCompanyUtil` の本社会社コード）。

### パラメータの受け渡し経路

```
jobnet 定義 / JobSchedulerContext のマージ済みパラメータ
  → InvokeJobLifecycle#createParameters() が BatchContext に設定
  → BatchParameterResolver.resolve() が JobContext へ変換
  → ProcedureKickerPreLogic02 が setJobIdentifier(sys#jobnet#job 分解)
      → BFTM1020 からオプション取得(VEGA2CORE.Option) → defaultContext 快照
      → setDefaultCmdParams(JOB_OPT_KEY=spName を反映) → -n/-nCancel 解析
  → ProcedureKickerPreLogic03 が ID 検証と spName 空文字検証
  → ProcedureKickerBLogic が SP の IN(1..4) にセット
```

予約パラメータ（`companyCd` / `userCd` / `localeId` 等）は framework が自動で入れる。

## 4. 設定変更の方法

設定はすべて `biz-p01vega.dicon` の `<property>` を編集する。主な項目：

- DB 接続情報は **framework の `jdbcManager` 側で管理**する（本 dicon には無い）。
  `biz-persistence-service.dicon` / framework のデータソース設定を参照。
- `procedureKickerBLogic` の `procedureSql` — SP 呼び出しテンプレート
- `procedureKickerBLogic` と `batchStatusMapper` の `returnCd*` — 4 段階判定のしきい値
- `vegaOptionDao` の `optionSql` — BFTM1020 のオプション取得 SQL（`VEGA2CORE.Option` 相当）

既定の `spName` は dicon の字面量ではなく **BFTM1020 表から取得**する（VEGA 原コードと同じ）。
`system_id` / `jobnet_id` / `job_id` は `BatchParameterResolver` が組み立てた
`jobRequestNo`（`sysId#jobnetId#jobId`）から `setJobIdentifier` が分解して設定する。
BFTM1020 に `JOB_OPT_KEY='spName'` の行が無い場合は spName は設定されず、
ProcedureKickerPreLogic03 の空文字チェック（{@code E_NOT_CONFIGURED} = `E.FMS.P01VEGA.0003`）でエラーとなる。
SQL 文法エラー時は WARN(`W.FMS.P01VEGA.0000`) を出してオプション取得をスキップする。

メッセージは biz フレームワークの `com.biz_integral.foundation.core.message.Message` を使用し、
コードは `<レベル>.FMS.P01VEGA.<4桁連番>` 規約（レベル E/W/I ごとに 0000 から連番）。
レベルはコード先頭文字から `MessageCodes#levelOf` で導出し、旧 VEGA2 の `level` フィールドは廃止した。
日本語本文は `fms-p01vega-messages_ja.properties` に定義し、パスは `vegaMessages` の `resource` で指定する。

## 5. 結果ステータスとトランザクション

本 job の DB アクセスは BLogic / DAO が biz の `jdbcManager`
（`selectBySql` / `callBySql`）経由で行い、**commit / rollback は framework の
トランザクション管理に委譲する**。自前の Connection 取得・クローズは行わない。

- BFTM1020 取得: `VegaOptionDao` が `jdbcManager.selectBySql(Map.class, optionSql, ...)`
- SP 呼び出し: `ProcedureKickerBLogicImpl` が `jdbcManager.callBySql(sql, params).execute()`。
  `ProcedureKickerParams` の `@Out` フィールドへ 5 つの OUT が書き戻され、JobContext へ反映される。
- SQL 文法エラーは `SQLRuntimeException` → `VegaOptionLookupException#isSyntaxError()` で判別し、
  オプション取得は WARN スキップ、SP 呼び出しは `E_SQL_ERROR` を付与して FATAL とする。

| returnCd | BatchStatus | framework 側 JobResult |
|---|---|---|
| `< warn` | `SUCCESS` | SUCCESS |
| `warn 〜 aec` | `WARNING` | WARNING |
| `aec 〜 ae`, `>= ae` | `ERROR` | ERROR |
| SQL エラー | `FATAL` | ERROR (abort) |

検証失敗（spName 不正など）は `JobApplicationRuntimeException` を投げ、
framework が ERROR として処理する。

## 6. ビルドと検証

```sh
mvn compile
```

Java 11 準拠（class major 55）。framework 側の jar は `lib/*.jar` を `system` scope
で参照する。jdbcManager の型（`org.seasar.extension.jdbc.*`）をコンパイルするため
`s2-tiger-2.4.48.jar` と `s2-framework-2.4.48.jar` を lib に追加した（両者は framework
実行環境の jar と同一で、実行時は framework 側が提供する）。
このほか PostgreSQL ドライバ・slf4j-api（framework のメッセージ生成に必要）・
javax.annotation-api（`@Resource`。Java 11 で JDK から削除されたため明示依存）が Maven 依存。

`@Resource` の動作確認は S2Container 実行 jar が未提供のため、dicon と同じ
コンポーネント名を使って反射で注入を再現し、13 フィールドすべてが解決できることと
returnCd 4 段階のマッピングを確認した（一時テストは削除済み）。

検証済み：`mvn compile` 成功、dicon XML well-formed、dicon と同じ装配で
returnCd `50/150/250/350` → `success/warning/error/error` の 4/4 マッピング一致。
