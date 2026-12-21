/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.domain.dto.procedureKicker;

import org.seasar.extension.jdbc.annotation.Out;
import java.sql.Timestamp;

/**
 * ProcedureKicker ストアドプロシージャ呼び出しのパラメータ Bean。
 *
 * <p>フィールド宣言順が SQL テンプレート {@code { call sp(?,?,?,?,?,?,?,?,?) }} の
 * プレースホルダ順（4 IN + 5 OUT）と一致する。S2Dao の {@code AbstractModuleCall} は
 * 宣言フィールドを順にバインドし、{@link Out} 付きフィールドへ execute 後に
 * OUT 値を書き戻す（旧コードの {@code registerOutParameter} + {@code getObject} 相当）。</p>
 *
 * @author HAIPING NIE
 */
public class ProcedureKickerParams {

    // ---- 4 IN（宣言順 = プレースホルダ 1..4）----
    /** システムID。 */
    private String sysId;
    /** ジョブネットID。 */
    private String jobnetId;
    /** ジョブID。 */
    private String jobId;
    /** 監査タイムスタンプ。 */
    private Timestamp auditTStamp;

    // ---- 5 OUT（宣言順 = プレースホルダ 5..9）----
    /** リターンコード（旧 returnCd / Types.NUMERIC）。 */
    @Out
    private Integer returnCd;
    /** メッセージコード（旧 msgCd / Types.VARCHAR）。 */
    @Out
    private String msgCd;
    /** メッセージパラメータ（旧 msgVal / Types.VARCHAR）。 */
    @Out
    private String msgVal;
    /** 処理ステップ（旧 procStep / Types.VARCHAR）。 */
    @Out
    private String procStep;
    /** エラーキー（旧 errKey / Types.VARCHAR）。 */
    @Out
    private String errKey;

    /**
     * 空のパラメータ Bean を生成する。
     */
    public ProcedureKickerParams() {
    }

    /**
     * システムID（IN  parameter 1）を返す。
     *
     * @return システムID
     */
    public String getSysId() {
        return sysId;
    }

    /**
     * システムID（IN  parameter 1）を設定する。
     *
     * @param sysId システムID
     */
    public void setSysId(String sysId) {
        this.sysId = sysId;
    }

    /**
     * ジョブネットID（IN  parameter 2）を返す。
     *
     * @return ジョブネットID
     */
    public String getJobnetId() {
        return jobnetId;
    }

    /**
     * ジョブネットID（IN  parameter 2）を設定する。
     *
     * @param jobnetId ジョブネットID
     */
    public void setJobnetId(String jobnetId) {
        this.jobnetId = jobnetId;
    }

    /**
     * ジョブID（IN  parameter 3）を返す。
     *
     * @return ジョブID
     */
    public String getJobId() {
        return jobId;
    }

    /**
     * ジョブID（IN  parameter 3）を設定する。
     *
     * @param jobId ジョブID
     */
    public void setJobId(String jobId) {
        this.jobId = jobId;
    }

    /**
     * 監査タイムスタンプ（IN  parameter 4）を返す。
     *
     * @return 監査タイムスタンプ
     */
    public Timestamp getAuditTStamp() {
        return auditTStamp;
    }

    /**
     * 監査タイムスタンプ（IN  parameter 4）を設定する。
     *
     * @param auditTStamp 監査タイムスタンプ
     */
    public void setAuditTStamp(Timestamp auditTStamp) {
        this.auditTStamp = auditTStamp;
    }

    /**
     * リターンコード（OUT parameter 5）を返す。
     *
     * @return リターンコード（SP 実行後 {@link Out} により書き込まれる）
     */
    public Integer getReturnCd() {
        return returnCd;
    }

    /**
     * メッセージコード（OUT parameter 6）を返す。
     *
     * @return メッセージコード
     */
    public String getMsgCd() {
        return msgCd;
    }

    /**
     * メッセージパラメータ（OUT parameter 7）を返す。
     *
     * @return メッセージパラメータ
     */
    public String getMsgVal() {
        return msgVal;
    }

    /**
     * 処理ステップ（OUT parameter 8）を返す。
     *
     * @return 処理ステップ
     */
    public String getProcStep() {
        return procStep;
    }

    /**
     * エラーキー（OUT parameter 9）を返す。
     *
     * @return エラーキー
     */
    public String getErrKey() {
        return errKey;
    }
}
