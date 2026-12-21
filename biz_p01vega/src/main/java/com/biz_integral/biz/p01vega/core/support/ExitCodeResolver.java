/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.support;

import javax.annotation.Resource;

import com.biz_integral.biz.p01vega.core.logging.MonitorLogger;

/**
 * 終了コード二次判定（{@code VEGA2TerasolunaLogger#afterReturningExecuteAdvice} 相当）。
 *
 * <p>担うのは VEGA2 の job 終了時 AOP のうち「終了コードの確定」まで:</p>
 * <ol>
 *   <li>既定終了コードの補完（{@code JobExecutor#setDefaultJobExitCode} 相当）:
 *       exitCode が null なら SP の returnCd で補う。</li>
 *   <li>warnFlg 昇格（元 408-413 行目）:
 *       {@code warnFlg && exitCode == ENDING_NORMALLY} なら ENDING_WITH_WARN へ昇格する。
 *       <b>注意</b>: 元の warnFlg は BFTL1010 開始ログ書込失敗時に立つ静的フラグであり、
 *       業務 WARN メッセージではない。biz 側は BFTL1010 を書かないため既定では false だが、
 *       変換構造を保ちテスト可能にするため引数として残す。</li>
 * </ol>
 *
 * <p>3 段階の監視ログ出力（VEGA2 の 414-447 行目 / VEGA9981-9983 相当）は
 * {@link MonitorLogger#logJobEnd(int)} へ委譲する。VEGA2 では同じ aspect 内に
 * 判定と出力が同居していたが、biz 側は監視チャネルを {@code MonitorLogger} に集約した。</p>
 *
 * <p><b>閾値について（2 系併存）:</b> {@link ExitCode} は framework の終了コード
 * （0/4/8/12/100/200）を保持し続け、本クラスと {@link MonitorLogger} は SP 判定と同じ目盛り
 * （warn=100 / appError=300）を個別に保持する。VEGA2 では exitCodeMap の
 * ENDING_WITH_WARN / ENDING_WITH_APP_ERROR が同一だったため 1 系で整合していたが、
 * biz 側は framework 終了コードと SP returnCd を分離したため閾値も 2 系とした。</p>
 *
 * <p>VEGA2 の {@code BFTL1010#setJobStts} / {@code System.exit} は framework が
 * BatchStatus とトランザクションを管理するため移植しない。</p>
 *
 * @author HAIPING NIE
 */
public final class ExitCodeResolver {

    /**
     * 既定のしきい値で {@link ExitCodeResolver} を生成する。
     */
    public ExitCodeResolver() {
    }

    /** ENDING_NORMALLY 相当（SP returnCd の正常下限）。 */
    private int endingNormally = 0;
    /** ENDING_WITH_WARN 相当。SP 判定の warn しきい値と同目盛り。 */
    private int warn = 100;
    /** VEGA2 exitCodeMap との互換用（SP 判定の appError しきい値）。判定自体は MonitorLogger 側。 */
    private int appError = 300;

    @Resource(name = "monitorLogger")
    private MonitorLogger monitorLogger;

    /**
     * 正常終了相当の終了コードを設定する。
     *
     * @param endingNormally 正常終了コード
     */
    public void setEndingNormally(int endingNormally) {
        this.endingNormally = endingNormally;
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
     * アプリケーションエラーのしきい値を設定する。
     *
     * @param appError エラーしきい値
     */
    public void setAppError(int appError) {
        this.appError = appError;
    }

    /**
     * 監視ログ出力先を設定する。
     *
     * @param monitorLogger 監視ログ門面
     */
    public void setMonitorLogger(MonitorLogger monitorLogger) {
        this.monitorLogger = monitorLogger;
    }

    /**
     * 終了コードを確定し、確定値を {@link MonitorLogger#logJobEnd(int)} へ渡して監視ログを出力する。
     *
     * @param jobStatus  二次判定対象の JobStatus（warnFlg 昇格時に exitCode が書き戻される）
     * @param spReturnCd SP が返した returnCd（exitCode が null の場合の補完値）
     * @param warnFlg    VEGA2 の warnFlg（BFTL1010 開始ログ書込失敗フラグ）。biz 側は既定 false
     * @return 確定した終了コード
     */
    public int resolve(JobStatus jobStatus, int spReturnCd, boolean warnFlg) {
        // 1. 既定終了コードの補完（VEGA2: JobExecutor#setDefaultJobExitCode 相当）
        int exitCode = jobStatus != null && jobStatus.getJobExitCode() != null
                ? jobStatus.getJobExitCode().intValue() : spReturnCd;

        // 2. warnFlg 昇格（VEGA2: 408-413 行目相当）
        if (warnFlg && exitCode == this.endingNormally) {
            exitCode = this.warn;
            if (jobStatus != null) {
                jobStatus.setJobExitCode(Integer.valueOf(exitCode));
            }
        }

        // 3. 3 段階の監視ログ（VEGA2: 414-447 行目相当）を monitoringLog チャネルへ委譲
        int resolved = exitCode;
        if (this.monitorLogger != null) {
            this.monitorLogger.logJobEnd(resolved);
        }
        return resolved;
    }
}
