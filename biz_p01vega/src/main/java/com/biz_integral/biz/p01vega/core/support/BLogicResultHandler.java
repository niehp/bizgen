/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.support;

import com.biz_integral.biz.p01vega.core.dto.BLogicResult;

/**
 * 結果ハンドラ（StandardBLogicResultHandler + VEGA2BLogicResultHandler 相当）。
 *
 * <p>反コンパイルソースの {@code StandardBLogicResultHandler#handle} の
 * ReturnCode 4 分派を忠実に移植する。VEGA2 の大自然なポイントは
 * {@code VEGA2BLogicResultHandler#processErrorContinue} のオーバーライドで、
 * 標準実装が WARN ログのみ出すところへ {@code jobStatus.setJobExitCode(...)}
 * を追加している点（コメント「WARNING is set for this job.」）。</p>
 *
 * <table border="1">
 * <caption>ReturnCode ごとの状態・終了コード反映</caption>
 *   <tr><th>ReturnCode</th><th>標準 process*</th><th>JobStatus.State</th><th>jobExitCode</th></tr>
 *   <tr><td>NORMAL_CONTINUE</td><td>processNormalContinue</td><td>変更なし</td><td>書き込まない</td></tr>
 *   <tr><td>NORMAL_END</td><td>processNormalEnd</td><td>ENDING_NORMALLY</td><td>書き込む</td></tr>
 *   <tr><td>ERROR_CONTINUE</td><td>processErrorContinue（VEGA2 拡張）</td><td>変更なし</td><td>書き込む（キモ）</td></tr>
 *   <tr><td>ERROR_END</td><td>processErrorEnd</td><td>ENDING_ABNORMALLY</td><td>書き込む</td></tr>
 * </table>
 *
 * <p>以前は {@code ProcedureKickerJob} の内部クラス
 * {@code BLogicResultHandlerHelper} として定義されていたが、
 * 単独ファイルへ切り出して本クラスに統合した。</p>
 *
 * @author HAIPING NIE
 */
public final class BLogicResultHandler {

    private BLogicResultHandler() {
    }

    /**
     * BLogicResult の結果を JobStatus へ反映する。
     *
     * @param jobStatus 更新対象の JobStatus
     * @param result    BLogic の実行結果（null の場合は何もしない）
     */
    public static void handle(JobStatus jobStatus, BLogicResult result) {
        if (result == null) {
            return;
        }

        // StandardBLogicResultHandler#handle: jobStatus.countBLogic(returnCode)
        ReturnCode returnCode = result.getReturnCode();
        jobStatus.countBLogic(returnCode);

        // StandardBLogicResultHandler#handle: switch(returnCode)
        switch (returnCode) {
            case NORMAL_CONTINUE:
                processNormalContinue(jobStatus, result);
                break;
            case NORMAL_END:
                processNormalEnd(jobStatus, result);
                break;
            case ERROR_CONTINUE:
                processErrorContinue(jobStatus, result);
                break;
            case ERROR_END:
                processErrorEnd(jobStatus, result);
                break;
            default:
                throw new IllegalArgumentException(
                        returnCode + " illegal ReturnCode");
        }
    }

    /** StandardBLogicResultHandler#processNormalContinue 相当。State も exitCode も触らない。 */
    private static void processNormalContinue(JobStatus jobStatus, BLogicResult result) {
        // 標準実装は batchUpdateMap を溜めるだけ。ProcedureKicker は単一 BLogic なので
        // ここでは何もしない（VEGA2 と同じ）。
    }

    /** StandardBLogicResultHandler#processNormalEnd 相当。 */
    private static void processNormalEnd(JobStatus jobStatus, BLogicResult result) {
        jobStatus.setJobState(JobStatus.State.ENDING_NORMALLY);
        setExitCode(jobStatus, result);
    }

    /**
     * VEGA2BLogicResultHandler#processErrorContinue 相当。
     * 標準は writeWarnLog のみだが、VEGA2 はここで jobExitCode を書き込む（キモ）。
     */
    private static void processErrorContinue(JobStatus jobStatus, BLogicResult result) {
        setExitCode(jobStatus, result);
    }

    /** StandardBLogicResultHandler#processErrorEnd 相当。 */
    private static void processErrorEnd(JobStatus jobStatus, BLogicResult result) {
        jobStatus.setJobState(JobStatus.State.ENDING_ABNORMALLY);
        setExitCode(jobStatus, result);
    }

    private static void setExitCode(JobStatus jobStatus, BLogicResult result) {
        if (result.getJobExitCode() != null) {
            jobStatus.setJobExitCode(result.getJobExitCode());
        }
    }
}
