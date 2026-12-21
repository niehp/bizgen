/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.support;

import com.biz_integral.biz.p01vega.core.dto.BLogicResult;
import com.biz_integral.biz.p01vega.core.dto.JobContext;
import com.biz_integral.extension.batch.support.BatchStatus;

/**
 * 処理結果 → framework の {@link BatchStatus} マッパー。
 *
 * <p>framework の既定マッピング（DefaultBatchStatusMappingFactory）では
 * SUCCESS / WARNING が COMMIT、ERROR / FATAL が ROLLBACK となる。
 * VEGA2 の returnCd 4 段階判定をこの 4 値へ落とし込む。
 * しきい値は dicon から注入される。</p>
 *
 * <table border="1">
 * <caption>VEGA2 判定と BatchStatus の対応</caption>
 *   <tr><th>VEGA2 判定</th><th>returnCd</th><th>BatchStatus</th><th>tx</th></tr>
 *   <tr><td>NORMAL_CONTINUE</td><td>&lt; warn</td><td>SUCCESS</td><td>COMMIT</td></tr>
 *   <tr><td>WARN</td><td>warn〜aec</td><td>WARNING</td><td>COMMIT</td></tr>
 *   <tr><td>ERROR_CONTINUE</td><td>aec〜ae</td><td>ERROR</td><td>ROLLBACK</td></tr>
 *   <tr><td>ERROR_END</td><td>&gt;= ae</td><td>ERROR</td><td>ROLLBACK</td></tr>
 *   <tr><td>SQL エラー</td><td>-</td><td>FATAL</td><td>ROLLBACK</td></tr>
 * </table>
 *
 * @author HAIPING NIE
 */
public final class BatchStatusMapper {

    /**
     * 既定のしきい値で {@link BatchStatusMapper} を生成する。
     */
    public BatchStatusMapper() {
    }

    private int warn = 100;
    private int appErrorContinue = 200;
    private int appError = 300;

    /**
     * 警告判定のしきい値を設定する。
     *
     * @param warn 警告しきい値
     */
    public void setWarn(int warn) {
        this.warn = warn;
    }

    /**
     * アプリケーションエラー継続のしきい値を設定する。
     *
     * @param appErrorContinue エラー継続しきい値
     */
    public void setAppErrorContinue(int appErrorContinue) {
        this.appErrorContinue = appErrorContinue;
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
     * SP のリターンコードから {@link BatchStatus} を判定する。
     *
     * @param returnCd SP が返したリターンコード
     * @return 判定されたバッチステータス
     */
    public BatchStatus map(int returnCd) {
        if (returnCd < warn) {
            return BatchStatus.SUCCESS;
        }
        if (returnCd < appErrorContinue) {
            return BatchStatus.WARNING;
        }
        if (returnCd < appError) {
            return BatchStatus.ERROR;
        }
        return BatchStatus.ERROR;
    }

    /**
     * {@link ReturnCode} を直接 {@link BatchStatus} へマップする（PreLogic の検証失敗など）。
     *
     * @param returnCode 処理結果コード（{@code null} の場合は {@code FATAL}）
     * @return マップされたバッチステータス
     */
    public BatchStatus map(ReturnCode returnCode) {
        if (returnCode == null) {
            return BatchStatus.FATAL;
        }
        switch (returnCode) {
            case NORMAL_CONTINUE:
            case NORMAL_END:
                return BatchStatus.SUCCESS;
            case ERROR_CONTINUE:
                return BatchStatus.ERROR;
            case ERROR_END:
                return BatchStatus.ERROR;
            default:
                return BatchStatus.FATAL;
        }
    }

    /**
     * SP からリターンコードが読めなかった場合（OUT が {@code null} 等）の扱いを判定する。
     *
     * @param context ジョブコンテキスト（{@code returnCd} を保持）
     * @return マップされたバッチステータス（{@code returnCd == 0} なら {@code FATAL}）
     */
    public BatchStatus mapMissingReturnCode(JobContext context) {
        return context.getReturnCd() == 0 ? BatchStatus.FATAL : map(context.getReturnCd());
    }
}
