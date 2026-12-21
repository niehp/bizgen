/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.logging;

/**
 * log4j.properties（→ {@code fms_p01vega.xml}）で定義されているロガーカテゴリを一元管理する定数クラス。
 *
 * <p>biz フレームワークの {@code BizLoggerFactory.getLogger(String)} は
 * 引数の文字列をそのまま {@code org.slf4j.LoggerFactory.getLogger(name)} へ渡すため、
 * <b>カテゴリ名 = logback のロガー名</b> になる。よって設定ファイル側の
 * {@code <logger name="...">} と本定数を一致させれば、appender / level がそのまま適用される。</p>
 *
 * <p>VEGA2 の {@code log4j.properties} に定義された 6 カテゴリとその出力先は次のとおり。</p>
 * <pre>
 *   カテゴリ                                    レベル  アペンダ       ファイル
 *   org.seasar.framework.container              WARN    debugLog       ../logs/vega.log   （framework 側が使用）
 *   jp.co.jsol.vega2                            INFO    debugLog       ../logs/vega.log   （診断 / errorLog）
 *   jp.co.jsol.vega2.logging.monitoring         INFO    monitoringLog  ../logs/monitoring.log
 *   jp.co.jsol.vega2.logging.appsconsole        INFO    appConsoleLog  ../logs/app_cosole.log
 *   jp.co.jsol.vega2.logging.checkpoint         INFO    checkpointLog  ../logs/checkpoint.log（既定はコメントアウト）
 *   jp.co.jsol.vega2sample.MTB0000              INFO    batchAppLog    ../logs/batch_app.log
 * </pre>
 *
 * <p>{@code rootCategory=WARN, debugLog, consoleLog} のため、
 * 明示 appender を持たないカテゴリは root の {@code debugLog / consoleLog} を継承する。</p>
 *
 * @author HAIPING NIE
 */
public final class LogCategories {

    /** Seasar / biz framework 自身のログ（{@code org.seasar.framework.container=WARN}）。 */
    public static final String SEASAR_CONTAINER = "org.seasar.framework.container";

    /**
     * VEGA2 診断ログのルートカテゴリ（{@code jp.co.jsol.vega2=INFO}, appender={@code debugLog}）。
     * VEGA2 の {@code errorLog} は {@code LogFactory.getLog(XxxLogger.class)} であり、
     * このカテゴリ配下（{@code jp.co.jsol.vega2.logger.*}）に属する。
     */
    public static final String VEGA2 = "jp.co.jsol.vega2";

    /** VEGA2 の各 logger クラスが属するカテゴリの接頭辞（{@code VEGA2 + ".logger"}）。 */
    public static final String VEGA2_LOGGER_PREFIX = VEGA2 + ".logger";

    /** 監視ログ（{@code jp.co.jsol.vega2.logging.monitoring=INFO}, appender={@code monitoringLog}）。 */
    public static final String MONITORING = "jp.co.jsol.vega2.logging.monitoring";

    /** 業務シェルコンソールログ（{@code ...appsconsole=INFO}, appender={@code appConsoleLog}）。 */
    public static final String APPS_CONSOLE = "jp.co.jsol.vega2.logging.appsconsole";

    /** チェックポイントログ（{@code ...checkpoint=INFO}, appender={@code checkpointLog}、既定は無効）。 */
    public static final String CHECKPOINT = "jp.co.jsol.vega2.logging.checkpoint";

    /** Classlicker 業務用クラス（{@code jp.co.jsol.vega2sample.MTB0000=INFO}, appender={@code batchAppLog}）。 */
    public static final String BATCH_APP = "jp.co.jsol.vega2sample.MTB0000";

    private LogCategories() {
        // 定数のみを提供するユーティリティクラス。
    }
}
