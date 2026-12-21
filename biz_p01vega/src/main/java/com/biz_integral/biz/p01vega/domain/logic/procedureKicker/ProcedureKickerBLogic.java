/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.domain.logic.procedureKicker;

import com.biz_integral.biz.p01vega.core.dto.BLogicResult;
import com.biz_integral.biz.p01vega.core.dto.JobContext;

/**
 * ストアドプロシージャ呼び出し BLogic のインターフェース。
 *
 * <p>biz フレームワークの規約に従い、インターフェース（Logic）と実装（Impl）を分離する。
 * 実装は {@code com.biz_integral.biz.p01vega.domain.logic.procedureKicker.impl.ProcedureKickerBLogicImpl}。dicon では Impl をコンポーネント登録し、
 * 呼び出し側はこのインターフェース型で {@code @Resource} 注入を受ける。</p>
 *
 * <p>DB アクセスは biz の {@code jdbcManager} 経由で行い、トランザクションは
 * framework に委譲する（自前の Connection 管理は行わない）。</p>
 *
 * @author HAIPING NIE
 */
public interface ProcedureKickerBLogic {

    /**
     * SP を呼び出し、OUT パラメータを {@code context} へ書き戻して結果を返す。
     *
     * @param context ジョブ内で共有されるコンテキスト
     * @return 業務処理結果
     */
    BLogicResult execute(JobContext context);
}
