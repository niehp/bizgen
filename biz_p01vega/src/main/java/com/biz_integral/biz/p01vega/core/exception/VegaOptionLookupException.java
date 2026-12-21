/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.exception;


/**
 * BFTM1020（VEGA2CORE.Option）取得失敗を表す例外。
 *
 * <p>jdbcManager は SQL 例外を {@code SQLRuntimeException} でラップして投げるため、
 * 元コードの {@code BadSqlGrammarException} / 一般 {@code SQLException} の区別を
 * 呼び出し側（PreLogic02）で行えるよう、ここで原因分析結果を保持して再スローする。</p>
 *
 * @author HAIPING NIE
 */
public class VegaOptionLookupException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    /** SQL 文法エラー（旧 BadSqlGrammarException 相当）かどうか。 */
    private final boolean syntaxError;

    /**
     * オプション取得失敗例外を生成する。
     *
     * @param message     例外メッセージ
     * @param cause       原因となった例外
     * @param syntaxError SQL 文法エラー（旧 {@code BadSqlGrammarException} 相当）なら {@code true}
     */
    public VegaOptionLookupException(String message, Throwable cause, boolean syntaxError) {
        super(message, cause);
        this.syntaxError = syntaxError;
    }

    /**
     * SQL 文法エラーに起因するかどうかを返す。
     *
     * @return 文法エラーなら {@code true}
     */
    public boolean isSyntaxError() {
        return syntaxError;
    }
}
