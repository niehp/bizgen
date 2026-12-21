/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.dto;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.io.Serializable;
import java.util.Arrays;

/**
 * ProcedureKickerJobContext 相当。
 * VEGA2PreLogic02 が default/before/after の 3 スナップショットを
 * オブジェクト直列化で複製する点を再現するため Serializable を実装する。
 *
 * @author HAIPING NIE
 */
public class JobContext implements Serializable {

    /**
     * 空のジョブコンテキストを生成する。
     */
    public JobContext() {
    }

    private static final long serialVersionUID = -8359966740396607746L;

    /** ジョブID。 */
    private String jobId;
    /** ジョブリクエスト番号（{@code sysId#jobnetId#jobId} 形式）。 */
    private String jobRequestNo;
    /** コマンドラインパラメータ配列。 */
    private String[] parameter = new String[0];
    /** 上書きオプション（{@code -po}）指定有無。 */
    private boolean parameterOverwrite;

    // VEGA2JobContext 由来
    /** VEGA2 のシステムID。 */
    private String vegaSysId;
    /** VEGA2 のジョブネットID。 */
    private String vegaJobnetId;
    /** VEGA2 のジョブID。 */
    private String vegaJobId;

    // ProcedureKickerJobContext 由来
    /** 呼び出すストアドプロシージャ名。 */
    private String spName;
    /** SP が返したメッセージコード。 */
    private String msgid;
    /** SP が返したメッセージパラメータ。 */
    private String msgval;
    /** SP が返したリターンコード。 */
    private int returnCd;
    /** SP が返した処理ステップ。 */
    private String procstep;
    /** SP が返したエラーキー。 */
    private String errkey;

    /**
     * ジョブID を返す。
     *
     * @return JobId の値
     */
    public String getJobId() { return jobId; }
    /**
     * ジョブID を設定する。
     *
     * @param jobId 設定するジョブID
     */
    public void setJobId(String jobId) { this.jobId = jobId; }

    /**
     * ジョブリクエスト番号を返す。
     *
     * @return JobRequestNo の値
     */
    public String getJobRequestNo() { return jobRequestNo; }
    /**
     * ジョブリクエスト番号を設定する。
     *
     * @param jobRequestNo 設定するジョブリクエスト番号
     */
    public void setJobRequestNo(String jobRequestNo) { this.jobRequestNo = jobRequestNo; }

    /**
     * コマンドラインパラメータ配列を返す。
     *
     * @return Parameter の値
     */
    public String[] getParameter() { return parameter; }
    /**
     * コマンドラインパラメータ配列を設定する。{@code null} は空配列に正規化する。
     *
     * @param parameter 設定するパラメータ配列（{@code null} 可）
     */
    public void setParameter(String[] parameter) {
        this.parameter = parameter == null ? new String[0] : parameter;
    }

    /**
     * 上書きオプション（{@code -po}）が指定されたかどうかを返す。
     *
     * @return ParameterOverwrite の値
     */
    public boolean isParameterOverwrite() { return parameterOverwrite; }
    /**
     * 上書きオプション（{@code -po}）指定有無を設定する。
     *
     * @param parameterOverwrite 上書きされた場合は {@code true}
     */
    public void setParameterOverwrite(boolean parameterOverwrite) {
        this.parameterOverwrite = parameterOverwrite;
    }

    /**
     * システムID を返す。
     *
     * @return VegaSysId の値
     */
    public String getVegaSysId() { return vegaSysId; }
    /**
     * システムID を設定する。
     *
     * @param vegaSysId 設定するシステムID
     */
    public void setVegaSysId(String vegaSysId) { this.vegaSysId = vegaSysId; }

    /**
     * ジョブネットID を返す。
     *
     * @return VegaJobnetId の値
     */
    public String getVegaJobnetId() { return vegaJobnetId; }
    /**
     * ジョブネットID を設定する。
     *
     * @param vegaJobnetId 設定するジョブネットID
     */
    public void setVegaJobnetId(String vegaJobnetId) { this.vegaJobnetId = vegaJobnetId; }

    /**
     * VEGA2 側のジョブID を返す。
     *
     * @return VegaJobId の値
     */
    public String getVegaJobId() { return vegaJobId; }
    /**
     * VEGA2 側のジョブID を設定する。
     *
     * @param vegaJobId 設定するジョブID
     */
    public void setVegaJobId(String vegaJobId) { this.vegaJobId = vegaJobId; }

    /**
     * 呼び出すストアドプロシージャ名を返す。
     *
     * @return SpName の値
     */
    public String getSpName() { return spName; }
    /**
     * 呼び出すストアドプロシージャ名を設定する。
     *
     * @param spName 設定するプロシージャ名
     */
    public void setSpName(String spName) { this.spName = spName; }

    /**
     * SP が返したメッセージコードを返す。
     *
     * @return Msgid の値
     */
    public String getMsgid() { return msgid; }
    /**
     * メッセージコードを設定する。
     *
     * @param msgid 設定するメッセージコード
     */
    public void setMsgid(String msgid) { this.msgid = msgid; }

    /**
     * SP が返したメッセージパラメータを返す。
     *
     * @return Msgval の値
     */
    public String getMsgval() { return msgval; }
    /**
     * メッセージパラメータを設定する。
     *
     * @param msgval 設定するメッセージパラメータ
     */
    public void setMsgval(String msgval) { this.msgval = msgval; }

    /**
     * SP が返したリターンコードを返す。
     *
     * @return ReturnCd の値
     */
    public int getReturnCd() { return returnCd; }
    /**
     * リターンコードを設定する。
     *
     * @param returnCd 設定するリターンコード
     */
    public void setReturnCd(int returnCd) { this.returnCd = returnCd; }

    /**
     * SP が返した処理ステップを返す。
     *
     * @return Procstep の値
     */
    public String getProcstep() { return procstep; }
    /**
     * 処理ステップを設定する。
     *
     * @param procstep 設定する処理ステップ
     */
    public void setProcstep(String procstep) { this.procstep = procstep; }

    /**
     * SP が返したエラーキーを返す。
     *
     * @return Errkey の値
     */
    public String getErrkey() { return errkey; }
    /**
     * エラーキーを設定する。
     *
     * @param errkey 設定するエラーキー
     */
    public void setErrkey(String errkey) { this.errkey = errkey; }

    /**
     * VEGA2PreLogic02#clone と同じ深い複製を行う。
     *
     * <p>オブジェクト直列化／復元により、パラメータ配列を含む全フィールドを
     * 独立したコピーとして複製する。スナップショット取得に使用する。</p>
     *
     * @param <T> 戻り値のコンテキスト型
     * @return 複製されたコンテキスト
     * @throws IllegalStateException 直列化／復元に失敗した場合
     */
    @SuppressWarnings("unchecked")
    public <T extends JobContext> T deepCopy() {
        try {
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            ObjectOutputStream oos = new ObjectOutputStream(baos);
            oos.writeObject(this);
            oos.close();
            ObjectInputStream ois = new ObjectInputStream(
                    new ByteArrayInputStream(baos.toByteArray()));
            try {
                return (T) ois.readObject();
            } finally {
                ois.close();
            }
        } catch (IOException e) {
            throw new IllegalStateException("コンテキストの複製に失敗しました", e);
        } catch (ClassNotFoundException e) {
            throw new IllegalStateException("コンテキストの複製に失敗しました", e);
        }
    }

    /**
     * デバッグ用に主要フィールドを文字列表現で返す。
     *
     * @return コンテキストの文字列表現
     */
    @Override
    public String toString() {
        return "JobContext{jobId=" + jobId
                + ", jobRequestNo=" + jobRequestNo
                + ", parameter=" + Arrays.toString(parameter)
                + ", sysId=" + vegaSysId
                + ", jobnetId=" + vegaJobnetId
                + ", spName=" + spName + "}";
    }
}
