/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.dto;

import com.biz_integral.foundation.core.message.Message;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import com.biz_integral.biz.p01vega.core.message.MessageCodes;
import com.biz_integral.biz.p01vega.core.support.ExitCode;
import com.biz_integral.biz.p01vega.core.support.JobStatus;
import com.biz_integral.biz.p01vega.core.support.ReturnCode;

/**
 * 業務処理結果（BLogicResult 相当）。
 * VEGA2 では jobExitCode を結果に保持し、ResultHandler が JobStatus へ書き込む。
 *
 * <p>メッセージは biz フレームワークの {@link Message} を使用する。
 * レベルはコード先頭（E/W/I）から {@link MessageCodes#levelOf(String)} で導出する。</p>
 *
 * @author HAIPING NIE
 */
public final class BLogicResult {

    private final ReturnCode returnCode;
    private final Integer jobExitCode;
    private final List<Message> messages = new ArrayList<Message>();

    /**
     * 業務処理結果を生成する。
     *
     * @param returnCode  処理結果コード
     * @param jobExitCode ジョブ終了コード（{@code null} の場合は未設定）
     */
    public BLogicResult(ReturnCode returnCode, Integer jobExitCode) {
        this.returnCode = returnCode;
        this.jobExitCode = jobExitCode;
    }

    /**
     * 処理結果コードを返す。
     *
     * @return 処理結果コード
     */
    public ReturnCode getReturnCode() {
        return returnCode;
    }

    /**
     * ジョブ終了コードを返す。
     *
     * @return ジョブ終了コード（未設定の場合は {@code null}）
     */
    public Integer getJobExitCode() {
        return jobExitCode;
    }

    /**
     * メッセージを追加する。
     *
     * @param message 追加するメッセージ
     */
    public void addMessage(Message message) {
        messages.add(message);
    }

    /**
     * 保持するメッセージ一覧を返す（変更不可）。
     *
     * @return メッセージ一覧の読み取り専用ビュー
     */
    public List<Message> getMessages() {
        return Collections.unmodifiableList(messages);
    }

    /**
     * メッセージグループ（{@code ERROR} / {@code WARN} / {@code INFO}）を重複なく返す。
     *
     * @return メッセージグループの集合（出現順）
     */
    public Set<String> getGroups() {
        Set<String> groups = new LinkedHashSet<String>();
        for (Message m : messages) {
            groups.add(MessageCodes.levelOf(m.getMessageCode()));
        }
        return groups;
    }

    /**
     * メッセージ一覧から終了コードを導出して {@link BLogicResult} を生成する
     * （VEGA2PreLogic02 / 03 と同じ分派ルール）。
     *
     * <p>{@code ERROR} が含まれれば {@code ERROR_END}、なければ {@code WARN} で
     * {@code ERROR_CONTINUE}、いずれも無ければ {@code NORMAL_CONTINUE} とする。</p>
     *
     * @param messages 判定対象のメッセージ一覧
     * @param exitCode 終了コード-accessor（{@code ENDING_WITH_*} の解決に使用）
     * @return 判定結果を保持する BLogicResult
     */
    public static BLogicResult byMessages(List<Message> messages, ExitCode exitCode) {
        BLogicResult result;
        Set<String> groups = new LinkedHashSet<String>();
        for (Message m : messages) {
            groups.add(MessageCodes.levelOf(m.getMessageCode()));
        }
        if (groups.contains(MessageCodes.GROUP_ERROR)) {
            result = new BLogicResult(ReturnCode.ERROR_END,
                    exitCode.get("ENDING_WITH_APP_ERROR"));
        } else if (groups.contains(MessageCodes.GROUP_WARN)) {
            result = new BLogicResult(ReturnCode.ERROR_CONTINUE,
                    exitCode.get("ENDING_WITH_WARN"));
        } else {
            result = new BLogicResult(ReturnCode.NORMAL_CONTINUE,
                    exitCode.get("ENDING_NORMALLY"));
        }
        for (Message m : messages) {
            result.addMessage(m);
        }
        return result;
    }

    /**
     * 主要フィールドの文字列表現を返す。
     *
     * @return 処理結果の文字列表現
     */
    @Override
    public String toString() {
        return "BLogicResult{returnCode=" + returnCode
                + ", jobExitCode=" + jobExitCode
                + ", messages=" + messages.size() + "}";
    }
}
