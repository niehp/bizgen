/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.domain.logic.procedureKicker;

import com.biz_integral.foundation.core.message.Message;
import java.util.List;

import com.biz_integral.biz.p01vega.core.dto.JobContext;
import com.biz_integral.biz.p01vega.core.support.SupportLogic;

/**
 * パラメータ検証 PreLogic のインターフェース。
 *
 * <p>biz フレームワークの規約に従い、インターフェース（Logic）と実装（Impl）を分離する。
 * 実装は {@code com.biz_integral.biz.p01vega.domain.logic.procedureKicker.impl.ProcedureKickerPreLogic03Impl}。反コンパイルソースの
 * {@code ProcedureKickerPreLogic03} と同じ検証順・メッセージコードを保持する。</p>
 *
 * @author HAIPING NIE
 */
public interface ProcedureKickerPreLogic03 extends SupportLogic<JobContext> {

    /**
     * ID とプロシージャ名を検証し、メッセージを {@code messages} へ追加する。
     *
     * @param context  検証対象のジョブコンテキスト
     * @param messages 検証メッセージの追加先
     */
    void validate(JobContext context, List<Message> messages);
}
