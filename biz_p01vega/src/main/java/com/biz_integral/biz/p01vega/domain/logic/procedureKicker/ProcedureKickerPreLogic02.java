/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.domain.logic.procedureKicker;

import com.biz_integral.biz.p01vega.core.dto.JobContext;
import com.biz_integral.biz.p01vega.core.support.SupportLogic;

/**
 * 既定オプション＋引数解析 PreLogic のインターフェース。
 *
 * <p>biz フレームワークの規約に従い、インターフェース（Logic）と実装（Impl）を分離する。
 * 実装は {@code com.biz_integral.biz.p01vega.domain.logic.procedureKicker.impl.ProcedureKickerPreLogic02Impl}。反コンパイルソースの
 * {@code ProcedureKickerPreLogic02} と同じ振る舞い（既定 spName の BFTM1020 取得、
 * -n / -nCancel / -po 解析、スナップショット取得タイミング）を保持する。</p>
 *
 * @author HAIPING NIE
 */
public interface ProcedureKickerPreLogic02 extends SupportLogic<JobContext> {

    /**
     * {@code setDefaultCmdParams} 実行前のコンテキスト快照を返す。
     *
     * <p>{@code -nCancel} 指定時はこの快照の {@code spName} へ戻す。</p>
     *
     * @return 既定オプション反映前のコンテキスト快照
     */
    JobContext getDefaultContext();
}
