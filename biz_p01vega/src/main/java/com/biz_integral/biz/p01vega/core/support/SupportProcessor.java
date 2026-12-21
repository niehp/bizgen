/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.support;

import java.util.ArrayList;
import java.util.List;

import com.biz_integral.biz.p01vega.core.dto.BLogicResult;
import com.biz_integral.biz.p01vega.core.dto.JobContext;

/**
 * StandardSupportProcessor 相当。
 *
 * <p>実行する SupportLogic は dicon の {@code <initMethod name="addLogic">}
 * で順に注入される（クラス名文字列からのリフレクション生成は行わない）。
 * ERROR_END が出た時点で後続を中断する。</p>
 *
 * @author HAIPING NIE
 */
public final class SupportProcessor {

    /**
     * 空の {@link SupportProcessor} を生成する。
     * Logic は {@link #addLogic(SupportLogic)} で追加する。
     */
    public SupportProcessor() {
    }

    private final List<SupportLogic<JobContext>> logics =
            new ArrayList<SupportLogic<JobContext>>();

    /**
     * 実行する Logic を実行順に追加する（dicon の {@code initMethod} から呼ばれる）。
     *
     * @param logic 追加する SupportLogic
     */
    public void addLogic(SupportLogic<JobContext> logic) {
        logics.add(logic);
    }

    /**
     * 登録されている Logic の数を返す。
     *
     * @return 登録済み Logic 数
     */
    public int size() {
        return logics.size();
    }

    /**
     * 登録された全 Logic を順に実行する。
     *
     * <p>{@code ERROR_END} が出た時点で後続の Logic を中断する。</p>
     *
     * @param context   ジョブ内で共有されるコンテキスト
     * @param jobStatus ジョブ状態（継続判定とカウントに使用）
     * @return 最後に実行した結果（途中中断の場合はその時点の結果）
     */
    public BLogicResult process(JobContext context, JobStatus jobStatus) {
        BLogicResult last = null;
        for (SupportLogic<JobContext> logic : logics) {
            if (!jobStatus.isContinue()) {
                break;
            }
            last = logic.execute(context);
            if (last != null) {
                jobStatus.countBLogic(last.getReturnCode());
                if (!last.getReturnCode().isContinue()) {
                    // ERROR_END でジョブを異常終了状態へ
                    jobStatus.setJobState(JobStatus.State.ENDING_ABNORMALLY);
                    if (last.getJobExitCode() != null) {
                        jobStatus.setJobExitCode(last.getJobExitCode());
                    }
                    break;
                }
            }
        }
        return last;
    }
}
