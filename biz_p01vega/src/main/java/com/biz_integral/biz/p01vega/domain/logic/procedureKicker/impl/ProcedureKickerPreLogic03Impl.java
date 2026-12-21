/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.domain.logic.procedureKicker.impl;

import com.biz_integral.foundation.core.message.Message;
import com.biz_integral.biz.p01vega.domain.logic.procedureKicker.ProcedureKickerPreLogic03;
import javax.annotation.Resource;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

import com.biz_integral.biz.p01vega.core.dto.BLogicResult;
import com.biz_integral.biz.p01vega.core.dto.JobContext;
import com.biz_integral.biz.p01vega.core.message.MessageCodes;
import com.biz_integral.biz.p01vega.core.support.ExitCode;
import com.biz_integral.biz.p01vega.core.support.ReturnCode;

/**
 * {@link ProcedureKickerPreLogic03} の実装。
 *
 * <p>元の継承構造 {@code VEGA2PreLogic03&lt;ProcedureKickerJobContext&gt;} を
 * 1 クラスへフラット化したもの。{@code validate()} の分派順・メッセージコードは
 * 反コンパイルソースと同一:</p>
 *
 * <ol>
 *   <li>{@code validateCommon}: システムID / ジョブネットID / ジョブID を検証</li>
 *   <li>{@code validateSpecific}: <b>spName の空文字チェックのみ</b>
 *       （E_NOT_CONFIGURED / プロシージャ名）。反コンパイルソースに正規表現チェックは無い。</li>
 * </ol>
 *
 * <p>いずれかで ERROR が出れば {@code ReturnCode.ERROR_END}、
 * WARN なら {@code ERROR_CONTINUE}、それ以外は {@code NORMAL_CONTINUE}
 * （VEGA2PreLogic03#execute と同じ分派）。</p>
 *
 * @author HAIPING NIE
 */
public class ProcedureKickerPreLogic03Impl implements ProcedureKickerPreLogic03 {

    @Resource(name = "vegaExitCode")
    private ExitCode vegaExitCode;

    /**
     * 既定設定で {@link ProcedureKickerPreLogic03Impl} を生成する。
     */
    public ProcedureKickerPreLogic03Impl() {
    }

    /**
     * パラメータ検証を実行し、結果を返す。
     *
     * @param context 検証対象のジョブコンテキスト
     * @return 検証結果（エラー／警告メッセージを保持）
     */
    @Override
    public BLogicResult execute(JobContext context) {
        List<Message> messages = new ArrayList<Message>();
        validate(context, messages);
        return BLogicResult.byMessages(messages, vegaExitCode);
    }

    /**
     * ID とプロシージャ名を検証し、メッセージを {@code messages} へ追加する
     * （VEGA2PreLogic03#validate 相当）。
     *
     * @param context  検証対象のジョブコンテキスト
     * @param messages 検証メッセージの追加先
     */
    @Override
    public void validate(JobContext context, List<Message> messages) {
        if (!validateCommon(context, messages)) {
            return;
        }
        if (!validateSpecific(context, messages)) {
            return;
        }
    }

    /**
     * システムID／ジョブネットID／ジョブID を検証する（VEGA2PreLogic03#validateCommon 相当）。
     *
     * @param context  検証対象のジョブコンテキスト
     * @param messages 検証メッセージの追加先
     * @return すべて正当なら {@code true}
     */
    protected boolean validateCommon(JobContext context, List<Message> messages) {
        boolean flg = true;

        // システムID: isNumberAlphabet / maxLength 10（源码は独立した 2 つの if）
        String sysId = context.getVegaSysId();
        if (!isBlank(sysId)) {
            if (!Pattern.matches("[0-9a-zA-Z]+", sysId)) {
                addMessage(messages, MessageCodes.E_SYSTEM_ID_FORMAT);
                flg = false;
            }
            if (sysId.length() > 10) {
                addMessage(messages, MessageCodes.E_SYSTEM_ID_LENGTH);
                flg = false;
            }
        } else {
            addMessage(messages, MessageCodes.E_NOT_CONFIGURED, "システムID");
            flg = false;
        }

        // ジョブネットID: isNumberAlphabetHyphoneUnderscore / maxLength 30
        String jobnetId = context.getVegaJobnetId();
        if (!isBlank(jobnetId)) {
            if (!Pattern.matches("[0-9a-zA-Z\\-\\_]+", jobnetId)) {
                addMessage(messages, MessageCodes.E_JOBNET_ID_FORMAT);
                flg = false;
            }
            if (jobnetId.length() > 30) {
                addMessage(messages, MessageCodes.E_JOBNET_ID_LENGTH);
                flg = false;
            }
        } else {
            addMessage(messages, MessageCodes.E_NOT_CONFIGURED, "ジョブネットID");
            flg = false;
        }

        // ジョブID: 源码は format と length が else-if（排他的）
        String jobId = context.getVegaJobId();
        if (!isBlank(jobId)) {
            if (!Pattern.matches("[0-9a-zA-Z\\-\\_]+", jobId)) {
                addMessage(messages, MessageCodes.E_JOB_ID_FORMAT);
                flg = false;
            } else if (jobId.length() > 30) {
                addMessage(messages, MessageCodes.E_JOB_ID_LENGTH);
                flg = false;
            }
        } else {
            addMessage(messages, MessageCodes.E_NOT_CONFIGURED, "ジョブID");
            flg = false;
        }

        return flg;
    }

    /**
     * プロシージャ名の空文字チェックのみを行う
     * （ProcedureKickerPreLogic03#validateSpecific 相当）。
     *
     * @param context  検証対象のジョブコンテキスト
     * @param messages 検証メッセージの追加先
     * @return プロシージャ名が設定されていれば {@code true}
     */
    protected boolean validateSpecific(JobContext context, List<Message> messages) {
        if (isBlank(context.getSpName())) {
            addMessage(messages, MessageCodes.E_NOT_CONFIGURED, "プロシージャ名");
            return false;
        }
        return true;
    }

    private static boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }

    private static void addMessage(List<Message> messages, String code,
                                   Object... values) {
        messages.add(new Message(code, values));
    }
}
