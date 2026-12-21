/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.support;

import java.util.HashMap;
import java.util.Map;

/**
 * 終了コード-accessor（ExitCodeAccessorImpl 相当）。
 *
 * <p>設定は dicon の {@code <property>} で注入される。
 * properties ファイルは使用しない。未定義コードは -1 を返す
 * （反コンパイルソースと同じ挙動）。</p>
 *
 * @author HAIPING NIE
 */
public final class ExitCode {

    /**
     * 空の終了コード-map で {@link ExitCode} を生成する。
     */
    public ExitCode() {
    }

    private final Map<String, Integer> exitCodeMap = new HashMap<String, Integer>();

    /**
     * 正常終了の終了コードを設定する（{@code ENDING_NORMALLY}）。
     *
     * @param value 設定する終了コード
     */
    public void setEndingNormally(int value) {
        exitCodeMap.put("ENDING_NORMALLY", Integer.valueOf(value));
    }

    /**
     * 警告終了の終了コードを設定する（{@code ENDING_WITH_WARN}）。
     *
     * @param value 設定する終了コード
     */
    public void setEndingWithWarn(int value) {
        exitCodeMap.put("ENDING_WITH_WARN", Integer.valueOf(value));
    }

    /**
     * アプリケーションエラーの終了コードを設定する（{@code ENDING_WITH_APP_ERROR}）。
     *
     * @param value 設定する終了コード
     */
    public void setEndingWithAppError(int value) {
        exitCodeMap.put("ENDING_WITH_APP_ERROR", Integer.valueOf(value));
    }

    /**
     * システムエラーの終了コードを設定する（{@code ENDING_WITH_SYS_ERROR}）。
     *
     * @param value 設定する終了コード
     */
    public void setEndingWithSysError(int value) {
        exitCodeMap.put("ENDING_WITH_SYS_ERROR", Integer.valueOf(value));
    }

    /**
     * 異常終了の終了コードを設定する（{@code ENDING_ABNORMALLY}）。
     *
     * @param value 設定する終了コード
     */
    public void setEndingAbnormally(int value) {
        exitCodeMap.put("ENDING_ABNORMALLY", Integer.valueOf(value));
    }

    /**
     * 中断の終了コードを設定する（{@code SUSPENDING}）。
     *
     * @param value 設定する終了コード
     */
    public void setSuspending(int value) {
        exitCodeMap.put("SUSPENDING", Integer.valueOf(value));
    }

    /**
     * 任意の終了コードを追加／上書きする（dicon からの設定用）。
     *
     * @param code  終了コード名
     * @param value 設定する終了コード値
     */
    public void put(String code, int value) {
        exitCodeMap.put(code, Integer.valueOf(value));
    }

    /**
     * 指定名の終了コードを返す。未定義の場合は {@code -1}。
     *
     * @param code 終了コード名
     * @return 終了コード値（未定義なら {@code -1}）
     */
    public int get(String code) {
        Integer value = exitCodeMap.get(code);
        return value == null ? -1 : value.intValue();
    }
}
