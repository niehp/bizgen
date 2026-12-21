/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.support;

import com.biz_integral.biz.p01vega.core.dto.BLogicResult;
import com.biz_integral.biz.p01vega.core.dto.JobContext;

/**
 * SupportLogic インターフェース（前処理・後処理の共通契約）。
 *
 * @author HAIPING NIE
 */
public interface SupportLogic<T extends JobContext> {

    /**
     * 前処理／後処理を実行する。
     *
     * @param context 共有コンテキスト（1 ジョブ内で同一インスタンス）
     * @return 処理結果。{@code ERROR_END} の場合は後続へ進まない。
     */
    BLogicResult execute(T context);
}
