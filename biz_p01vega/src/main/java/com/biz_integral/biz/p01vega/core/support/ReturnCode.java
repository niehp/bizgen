/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.support;

/**
 * 処理結果コード（terasoluna-batch ReturnCode 相当）。
 *
 * @author HAIPING NIE
 */
public enum ReturnCode {
    /** 正常継続（次の BLogic へ進む）。 */
    NORMAL_CONTINUE,
    /** 正常終了。 */
    NORMAL_END,
    /** 異常継続（警告。次の BLogic へ進む）。 */
    ERROR_CONTINUE,
    /** 異常終了（後続を中断）。 */
    ERROR_END;

    /**
     * 継続可能な結果コードかどうかを返す（{@link com.biz_integral.biz.p01vega.core.support.SupportProcessor} の判定に相当）。
     *
     * @return {@code NORMAL_CONTINUE} または {@code ERROR_CONTINUE} の場合 {@code true}
     */
    public boolean isContinue() {
        return this == NORMAL_CONTINUE || this == ERROR_CONTINUE;
    }
}
