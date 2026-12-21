/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.application.web.procedureKicker;

import com.biz_integral.biz.p01vega.core.dto.JobContext;
import com.biz_integral.extension.batch.support.BatchContext;

/**
 * BatchContext → JobContext 変換。
 *
 * <p>standalone 版ではコマンドライン引数（{@code -n} / {@code -nCancel}）と
 * jobRequestNo から JobContext を組み立てていたが、biz job では
 * job 定義のパラメータ（{@link BatchContext#getParameters()}）から取得する。
 * 既定値の補完は PreLogic チェーン（dicon で設定）へ委ねる。</p>
 *
 * <p>対応パラメータ名:</p>
 * <ul>
 *   <li>{@code spName} - 呼び出すプロシージャ名（{@code procedureName} も可）</li>
 *   <li>{@code sysId} - システムID（{@code vegaSysId} も可）</li>
 *   <li>{@code jobnetId} - ジョブネットID（{@code vegaJobnetId} も可）</li>
 *   <li>{@code jobId} - ジョブID（{@code vegaJobId} も可。未指定なら {@code taskId}）</li>
 * </ul>
 *
 * @author HAIPING NIE
 */
public final class BatchParameterResolver {

    /** プロシージャ名パラメータ（{@code -n} 相当）。 */
    public static final String PARAM_SP_NAME = "spName";
    /** プロシージャ名パラメータの別名。 */
    public static final String PARAM_SP_NAME_ALT = "procedureName";
    /** システムID パラメータ。 */
    public static final String PARAM_SYS_ID = "sysId";
    /** システムID パラメータの別名。 */
    public static final String PARAM_SYS_ID_ALT = "vegaSysId";
    /** ジョブネットID パラメータ。 */
    public static final String PARAM_JOBNET_ID = "jobnetId";
    /** ジョブネットID パラメータの別名。 */
    public static final String PARAM_JOBNET_ID_ALT = "vegaJobnetId";
    /** ジョブID パラメータ。 */
    public static final String PARAM_JOB_ID = "jobId";
    /** ジョブID パラメータの別名。 */
    public static final String PARAM_JOB_ID_ALT = "vegaJobId";

    private BatchParameterResolver() {
    }

    /**
     * {@link BatchContext} のパラメータから {@link JobContext} を生成する。
     *
     * <p>{@code sysId} / {@code jobnetId} / {@code jobId} が揃う場合は
     * {@code jobRequestNo} を {@code sysId#jobnetId#jobId} 形式で組み立て、
     * VEGA2 の {@code setJobIdentifier} と同じ経路を通す。</p>
     *
     * @param context biz job の実行コンテキスト
     * @return パラメータを反映したジョブコンテキスト
     */
    public static JobContext resolve(BatchContext context) {
        JobContext jobContext = new JobContext();

        String jobId = firstNonBlank(context, PARAM_JOB_ID, PARAM_JOB_ID_ALT);
        if (jobId == null) {
            jobId = context.getTaskId();
        }
        jobContext.setJobId(jobId);
        jobContext.setJobRequestNo(
                context.getInstanceId() != null ? context.getInstanceId() : jobId);

        String sysId = firstNonBlank(context, PARAM_SYS_ID, PARAM_SYS_ID_ALT);
        String jobnetId = firstNonBlank(context, PARAM_JOBNET_ID, PARAM_JOBNET_ID_ALT);
        jobContext.setVegaSysId(sysId);
        jobContext.setVegaJobnetId(jobnetId);
        jobContext.setVegaJobId(jobId);

        // VEGA2PreLogic02#setJobIdentifier は jobRequestNo を
        // "sysId#jobnetId#jobId" 形式として分解し、その 3 値で BFTM1020 を引く。
        // biz job ではパラメータからこの形式を組み立てて同じ経路を通す。
        // 3 値が揃わない場合は terasoluna の生 ID を渡し、
        // 元コードと同じく setJobIdentifier が不正と判定して BFTM1020 取得を中断する。
        if (sysId != null && jobnetId != null && jobId != null) {
            jobContext.setJobRequestNo(sysId + "#" + jobnetId + "#" + jobId);
        }

        jobContext.setSpName(firstNonBlank(context, PARAM_SP_NAME, PARAM_SP_NAME_ALT));

        return jobContext;
    }

    private static String firstNonBlank(BatchContext context, String... names) {
        for (String name : names) {
            String value = context.getParameter(name);
            if (value != null && !value.trim().isEmpty()) {
                return value;
            }
        }
        return null;
    }
}
