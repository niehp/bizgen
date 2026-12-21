/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.message;


/**
 * biz フレームワークのメッセージコード規約に従ったコード定義。
 *
 * <p>形式: {@code <レベル>.FMS.P01VEGA.<4桁連番>}。
 * レベルは先頭 1 文字がそのままメッセージのグループ（ERROR / WARN / INFO）を表し、
 * 旧 VEGA2 の {@code level} フィールドの代わりに使用する。
 * 連番はレベルごとに {@code 0000} から始まる。</p>
 *
 * <pre>
 *   ERROR: E.FMS.P01VEGA.xxxx
 *   WARN : W.FMS.P01VEGA.xxxx
 *   INFO : I.FMS.P01VEGA.xxxx
 * </pre>
 *
 * <p>{@link com.biz_integral.foundation.core.message.Message} には level フィールドが
 * 無いため、{@link #levelOf(String)} でコード先頭からグループを導出する。</p>
 *
 * @author HAIPING NIE
 */
public final class MessageCodes {

    private MessageCodes() {
    }

    // ---- INFO: I.FMS.P01VEGA.xxxx ----
    /** 正常終了（{@code I_NORMAL_END}）。 */
    public static final String I_NORMAL_END = "I.FMS.P01VEGA.0000";
    /** オプションが上書きされた（{@code I_OPTION_OVERWRITTEN}）。 */
    public static final String I_OPTION_OVERWRITTEN = "I.FMS.P01VEGA.0001";
    /** 監視ログ: 業務処理開始（{@code I_BLOGIC_START}）。引数 {0}=SP 名。 */
    public static final String I_BLOGIC_START = "I.FMS.P01VEGA.0002";
    /** 監視ログ: 業務処理終了（{@code I_BLOGIC_END}）。引数 {0}=SP 名, {1}=ステータス。 */
    public static final String I_BLOGIC_END = "I.FMS.P01VEGA.0003";
    /** 終了コード二次判定: 正常（{@code I_EXIT_CODE_NORMAL}, VEGA9981 相当）。引数 {0}=終了コード。 */
    public static final String I_EXIT_CODE_NORMAL = "I.FMS.P01VEGA.0004";
    /** 監視ログ: ジョブ開始（{@code I_JOB_START}, VEGA9901 相当）。 */
    public static final String I_JOB_START = "I.FMS.P01VEGA.0005";

    // ---- WARN: W.FMS.P01VEGA.xxxx ----
    /** オプション情報（BFTM1020）の取得に失敗（{@code W_OPTION_LOOKUP_FAILED}）。 */
    public static final String W_OPTION_LOOKUP_FAILED = "W.FMS.P01VEGA.0000";
    /** 業務処理が警告終了（{@code W_BUSINESS_WARNING}）。 */
    public static final String W_BUSINESS_WARNING = "W.FMS.P01VEGA.0001";
    /** 監視ログ: SP がメッセージコードを返さなかった（{@code W_MSGCD_NOT_SET}）。引数 {0}=SP 名。 */
    public static final String W_MSGCD_NOT_SET = "W.FMS.P01VEGA.0002";
    /** 終了コード二次判定: 警告（{@code W_EXIT_CODE_WARN}, VEGA9982 相当）。引数 {0}=終了コード。 */
    public static final String W_EXIT_CODE_WARN = "W.FMS.P01VEGA.0003";

    // ---- ERROR: E.FMS.P01VEGA.xxxx ----
    /** SQL 文法エラー（{@code E_SQL_ERROR}）。 */
    public static final String E_SQL_ERROR = "E.FMS.P01VEGA.0000";
    /** 業務処理が異常終了（{@code E_BUSINESS_ERROR}）。 */
    public static final String E_BUSINESS_ERROR = "E.FMS.P01VEGA.0001";
    /** 引数・オプションの指定が誤っている（{@code E_INVALID_OPTION}）。 */
    public static final String E_INVALID_OPTION = "E.FMS.P01VEGA.0002";
    /** {0} が設定されていない（{@code E_NOT_CONFIGURED}）。 */
    public static final String E_NOT_CONFIGURED = "E.FMS.P01VEGA.0003";
    /** サポートされていないオプションキー（{@code E_UNSUPPORTED_OPTION_KEY}）。 */
    public static final String E_UNSUPPORTED_OPTION_KEY = "E.FMS.P01VEGA.0004";
    /** オプション以外の引数が指定された（{@code E_POSITIONAL_ARGUMENT}）。 */
    public static final String E_POSITIONAL_ARGUMENT = "E.FMS.P01VEGA.0005";
    /** システムID の形式が不正（{@code E_SYSTEM_ID_FORMAT}）。 */
    public static final String E_SYSTEM_ID_FORMAT = "E.FMS.P01VEGA.0006";
    /** システムID が最大長を超過（{@code E_SYSTEM_ID_LENGTH}）。 */
    public static final String E_SYSTEM_ID_LENGTH = "E.FMS.P01VEGA.0007";
    /** ジョブネットID の形式が不正（{@code E_JOBNET_ID_FORMAT}）。 */
    public static final String E_JOBNET_ID_FORMAT = "E.FMS.P01VEGA.0008";
    /** ジョブネットID が最大長を超過（{@code E_JOBNET_ID_LENGTH}）。 */
    public static final String E_JOBNET_ID_LENGTH = "E.FMS.P01VEGA.0009";
    /** ジョブID の形式が不正（{@code E_JOB_ID_FORMAT}）。 */
    public static final String E_JOB_ID_FORMAT = "E.FMS.P01VEGA.0010";
    /** ジョブID が最大長を超過（{@code E_JOB_ID_LENGTH}）。 */
    public static final String E_JOB_ID_LENGTH = "E.FMS.P01VEGA.0011";
    /** 終了コード二次判定: 異常（{@code E_EXIT_CODE_ERROR}, VEGA9983 相当）。引数 {0}=終了コード。 */
    public static final String E_EXIT_CODE_ERROR = "E.FMS.P01VEGA.0012";
    /** 監視ログ: Job 例外（{@code E_JOB_EXCEPTION}, VEGA9923 相当）。 */
    public static final String E_JOB_EXCEPTION = "E.FMS.P01VEGA.0013";

    /** resetMessages で除去する上書き警告（{@code I_OPTION_OVERWRITTEN_ALT}）。 */
    public static final String I_OPTION_OVERWRITTEN_ALT = "I.FMS.P01VEGA.0001";

    /** エラーグループ（コード先頭 {@code E}）。 */
    public static final String GROUP_ERROR = "ERROR";
    /** 警告グループ（コード先頭 {@code W}）。 */
    public static final String GROUP_WARN = "WARN";
    /** 情報グループ（コード先頭 {@code I}）。 */
    public static final String GROUP_INFO = "INFO";

    /**
     * メッセージコード先頭のレベル文字からグループを返す。
     *
     * <p>規約外のコード（{@code null} や 2 文字未満を含む）は保守的に
     * {@code ERROR} として扱う。</p>
     *
     * @param messageCode メッセージコード
     * @return グループ名（{@code ERROR} / {@code WARN} / {@code INFO}）
     */
    public static String levelOf(String messageCode) {
        if (messageCode == null || messageCode.length() < 2) {
            return GROUP_ERROR;
        }
        switch (Character.toUpperCase(messageCode.charAt(0))) {
            case 'I':
                return GROUP_INFO;
            case 'W':
                return GROUP_WARN;
            case 'E':
                return GROUP_ERROR;
            default:
                return GROUP_ERROR;
        }
    }
}
