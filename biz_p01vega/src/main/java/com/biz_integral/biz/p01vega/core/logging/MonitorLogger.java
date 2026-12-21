/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.logging;

import com.biz_integral.foundation.core.logging.BizLogger;
import com.biz_integral.foundation.core.logging.BizLoggerFactory;
import com.biz_integral.foundation.core.logging.LogLevel;
import com.biz_integral.foundation.core.message.Message;
import javax.annotation.Resource;

import com.biz_integral.biz.p01vega.core.dto.BLogicResult;
import com.biz_integral.biz.p01vega.core.message.MessageAccessor;
import com.biz_integral.biz.p01vega.core.message.MessageCodes;

/**
 * VEGA2 の {@code monitoringLog} / {@code errorLog} 2 チャネルを biz 規約で再現する監視ログ門面。
 *
 * <p>反コンパイルソースでは各 logger が次の 2 つの {@code Log} を保持していた。</p>
 * <pre>
 *   monitoringLog = LogFactory.getLog("jp.co.jsol.vega2.logging.monitoring"); // 監視専用カテゴリ
 *   errorLog      = LogFactory.getLog(VEGA2XxxLogger.class);                  // クラス名カテゴリ（診断）
 * </pre>
 *
 * <p>本クラスは同じ 2 チャネルを {@link BizLogger} で再現する。カテゴリは
 * {@link LogCategories} の定数をそのまま使用するため、{@code log4j.properties}
 * （→ {@code fms_p01vega.xml}）の {@code <logger name="...">} 定義と一致し、
 * そこで指定された appender / level が実際に適用される。</p>
 * <ul>
 *   <li>{@code monitoringLog}: {@value LogCategories#MONITORING}
 *       （{@code log4j.category.jp.co.jsol.vega2.logging.monitoring=INFO, monitoringLog} →
 *       {@code ../logs/monitoring.log}）。ジョブ開始 / 終了 3 段階判定 / BLogicResult メッセージなどの
 *       「監視対象」の出力先。</li>
 *   <li>{@code errorLog}: {@value LogCategories#VEGA2_LOGGER_PREFIX}{@code .MonitorLogger}
 *       （{@code jp.co.jsol.vega2} 配下なので {@code jp.co.jsol.vega2=INFO, debugLog} →
 *       {@code ../logs/vega.log} を継承）。VEGA2 が {@code errorLog} に出していた
 *       AOP 切入点トレース、例外スタック、終了コード換算などの「診断」出力先。</li>
 * </ul>
 *
 * <p>出力形式は VEGA2 の {@code [messageCode] message} に合わせ、
 * {@code [<code>] <message>} とする（code は {@code E/W/I.FMS.P01VEGA.xxxx}）。
 * レベルはコード先頭文字（I / W / E）から判定し、{@link LogLevel} へ変換する。
 * 本文は {@link MessageAccessor} で自前の日本語リソースから解決するため、
 * framework 側のメッセージ登録には依存しない。</p>
 *
 * @author HAIPING NIE
 */
public class MonitorLogger {

    /** 監視ログ専用カテゴリ（log4j.properties の monitoringLog 定義と一致）。dicon から上書き可能。 */
    public static final String DEFAULT_MONITORING_CATEGORY = LogCategories.MONITORING;

    /** 診断ログ（VEGA2 の errorLog 相当）。jp.co.jsol.vega2 配下のカテゴリで debugLog を継承する。 */
    private static final String DIAGNOSTIC_CATEGORY =
            LogCategories.VEGA2_LOGGER_PREFIX + ".MonitorLogger";

    /** 診断ログ（VEGA2 の errorLog 相当）。 */
    private static final BizLogger ERROR_LOG = BizLoggerFactory.getLogger(DIAGNOSTIC_CATEGORY);

    private String monitoringCategory = DEFAULT_MONITORING_CATEGORY;
    private BizLogger monitoringLog;

    /** 終了コード 3 段階判定のしきい値（VEGA2: exitCodeAccessor の warn / app_error）。 */
    private int warn = 100;
    private int appError = 300;

    /** メッセージ本文の解決に使用（dicon の vegaMessages を @Resource で注入）。 */
    @Resource(name = "vegaMessages")
    private MessageAccessor messages;

    /**
     * 既定の監視カテゴリで {@link MonitorLogger} を生成する。
     */
    public MonitorLogger() {
        this.monitoringLog = BizLoggerFactory.getLogger(this.monitoringCategory);
    }

    // ---- 設定（dicon の <property> から注入） ----

    /**
     * 監視ログのカテゴリを設定する（dicon の {@code <property>} から注入）。
     *
     * <p>{@code null} または空文字の場合は無視する。</p>
     *
     * @param monitoringCategory 監視ログに使用するカテゴリ名
     */
    public void setMonitoringCategory(String monitoringCategory) {
        if (monitoringCategory == null || monitoringCategory.trim().isEmpty()) {
            return;
        }
        this.monitoringCategory = monitoringCategory;
        this.monitoringLog = BizLoggerFactory.getLogger(monitoringCategory);
    }

    /**
     * 現在の監視ログカテゴリを返す。
     *
     * @return 監視ログカテゴリ名
     */
    public String getMonitoringCategory() {
        return this.monitoringCategory;
    }

    /**
     * 警告判定のしきい値を設定する。
     *
     * @param warn 警告しきい値
     */
    public void setWarn(int warn) {
        this.warn = warn;
    }

    /**
     * エラー判定のしきい値を設定する。
     *
     * @param appError エラーしきい値
     */
    public void setAppError(int appError) {
        this.appError = appError;
    }

    /**
     * メッセージ本文の解決に使用する {@link MessageAccessor} を設定する。
     *
     * @param messages メッセージ-accessor
     */
    public void setMessages(MessageAccessor messages) {
        this.messages = messages;
    }

    // ---- 監視ログ出力（monitoringLog チャネル） ----

    /**
     * ジョブ開始の監視ログを出力する（VEGA9901 相当 / {@link MessageCodes#I_JOB_START}）。
     */
    public void logJobStart() {
        toMonitoring(LogLevel.INFO, MessageCodes.I_JOB_START, new Object[0]);
    }

    /**
     * ジョブ終了の監視ログ。VEGA2 の 3 段階判定（9981 / 9982 / 9983）を再現する。
     *
     * @param exitCode 確定した終了コード
     */
    public void logJobEnd(int exitCode) {
        if (exitCode < this.warn) {
            toMonitoring(LogLevel.INFO, MessageCodes.I_EXIT_CODE_NORMAL,
                    new Object[]{Integer.valueOf(exitCode)});
        } else if (exitCode < this.appError) {
            toMonitoring(LogLevel.WARN, MessageCodes.W_EXIT_CODE_WARN,
                    new Object[]{Integer.valueOf(exitCode)});
        } else {
            toMonitoring(LogLevel.ERROR, MessageCodes.E_EXIT_CODE_ERROR,
                    new Object[]{Integer.valueOf(exitCode)});
        }
    }

    /**
     * Job 例外の監視ログ（VEGA9923 相当 / VEGA2JobExceptionHandler#writeErrorLog 相当）。
     * errorLog にスタックトレース付きで出し、monitoringLog にも同じ本文を出す。
     */
    /**
     * Job 例外の監視ログを出力する（VEGA9923 相当）。
     *
     * <p>{@code errorLog} にスタックトレース付きで出力し、{@code monitoringLog} にも
     * 同じ本文を出力する。</p>
     *
     * @param cause  発生した例外
     * @param code   メッセージコード
     * @param params メッセージ引数
     */
    public void logJobException(Throwable cause, String code, Object... params) {
        String text = decorate(code, resolve(code, params));
        toDiagnostic(LogLevel.ERROR, text, cause);
        if (this.monitoringLog.isLoggable(LogLevel.ERROR)) {
            this.monitoringLog.log(LogLevel.ERROR, text);
        }
    }

    /**
     * {@link BLogicResult} が保持するメッセージをすべてレベル別に監視ログへ出力する。
     *
     * @param result 出力対象の処理結果（{@code null} の場合は何もしない）
     */
    public void logResult(BLogicResult result) {
        if (result == null) {
            return;
        }
        for (Message message : result.getMessages()) {
            log(message);
        }
    }

    /**
     * 単一メッセージをコード先頭のレベルで監視ログへ出力する。
     *
     * @param message 出力するメッセージ（{@code null} の場合は何もしない）
     */
    public void log(Message message) {
        if (message == null) {
            return;
        }
        String code = message.getMessageCode();
        toMonitoring(toLogLevel(code), code, message.getParams());
    }

    /**
     * 業務処理開始の監視ログを出力する（{@link MessageCodes#I_BLOGIC_START}）。
     *
     * @param spName 呼び出すプロシージャ名（メッセージ引数 {0}）
     */
    public void logStart(String spName) {
        toMonitoring(LogLevel.INFO, MessageCodes.I_BLOGIC_START, new Object[]{spName});
    }

    /**
     * 業務処理終了の監視ログを出力する（{@link MessageCodes#I_BLOGIC_END}）。
     *
     * @param spName 呼び出したプロシージャ名（メッセージ引数 {0}）
     * @param status 処理ステータス（メッセージ引数 {1}）
     */
    public void logEnd(String spName, String status) {
        toMonitoring(LogLevel.INFO, MessageCodes.I_BLOGIC_END,
                new Object[]{spName, status});
    }

    /**
     * SQL 文法エラーなど、例外を伴うエラー（VEGA2 の {@code errorLog.error(msg, cause)} 相当）。
     * errorLog にスタック付きで出し、monitoringLog にもコード付きで出す。
     */
    /**
     * 例外を伴うエラーを出力する（VEGA2 の {@code errorLog.error(msg, cause)} 相当）。
     *
     * <p>{@code errorLog} にスタック付きで出力し、{@code monitoringLog} にも
     * コード付きで出力する。</p>
     *
     * @param cause  発生した例外
     * @param code   メッセージコード
     * @param params メッセージ引数
     */
    public void logError(Throwable cause, String code, Object... params) {
        String text = decorate(code, resolve(code, params));
        toDiagnostic(LogLevel.ERROR, text, cause);
        LogLevel level = toLogLevel(code);
        if (this.monitoringLog.isLoggable(level)) {
            this.monitoringLog.log(level, text);
        }
    }

    // ---- 診断ログ出力（errorLog チャネル） ----

    /**
     * 診断デバッグログを出力する（VEGA2 の {@code errorLog.debug(...)} 相当）。
     *
     * @param text 出力するテキスト
     */
    public void debug(String text) {
        toDiagnostic(LogLevel.DEBUG, text, null);
    }

    /**
     * 診断警告ログを出力する（VEGA2 の {@code errorLog.warn(msg, e)} 相当）。
     *
     * @param text  出力するテキスト
     * @param cause 原因となった例外（{@code null} 可）
     */
    public void warn(String text, Throwable cause) {
        toDiagnostic(LogLevel.WARN, text, cause);
    }

    /**
     * 診断エラーログを出力する（VEGA2 の {@code errorLog.error(msg, e)} 相当）。
     *
     * @param text  出力するテキスト
     * @param cause 原因となった例外（{@code null} 可）
     */
    public void error(String text, Throwable cause) {
        toDiagnostic(LogLevel.ERROR, text, cause);
    }

    // ---- 内部ヘルパ ----

    private void toMonitoring(LogLevel level, String code, Object[] params) {
        if (this.monitoringLog.isLoggable(level)) {
            this.monitoringLog.log(level, decorate(code, resolve(code, params)));
        }
    }

    private static void toDiagnostic(LogLevel level, String text, Throwable cause) {
        if (!ERROR_LOG.isLoggable(level)) {
            return;
        }
        if (cause == null) {
            ERROR_LOG.log(level, text);
        } else {
            ERROR_LOG.log(level, text, cause);
        }
    }

    private String resolve(String code, Object[] params) {
        if (this.messages == null) {
            return code;
        }
        return this.messages.getMessage(code, params == null ? new Object[0] : params);
    }

    private static String decorate(String code, String text) {
        return "[" + code + "] " + text;
    }

    private static LogLevel toLogLevel(String code) {
        String group = MessageCodes.levelOf(code);
        if (MessageCodes.GROUP_INFO.equals(group)) {
            return LogLevel.INFO;
        }
        if (MessageCodes.GROUP_WARN.equals(group)) {
            return LogLevel.WARN;
        }
        return LogLevel.ERROR;
    }
}
