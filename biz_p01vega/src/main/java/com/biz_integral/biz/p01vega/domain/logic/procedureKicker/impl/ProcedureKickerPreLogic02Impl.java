/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.domain.logic.procedureKicker.impl;

import com.biz_integral.foundation.core.message.Message;
import com.biz_integral.biz.p01vega.domain.logic.procedureKicker.ProcedureKickerPreLogic02;
import javax.annotation.Resource;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import com.biz_integral.biz.p01vega.domain.dao.procedureKicker.VegaOptionDao;
import com.biz_integral.biz.p01vega.core.dto.BLogicResult;
import com.biz_integral.biz.p01vega.core.dto.JobContext;
import com.biz_integral.biz.p01vega.core.exception.VegaOptionLookupException;
import com.biz_integral.biz.p01vega.core.message.MessageCodes;
import com.biz_integral.biz.p01vega.core.support.ExitCode;

/**
 * {@link ProcedureKickerPreLogic02} の実装。
 *
 * <p>元の継承構造 {@code VEGA2PreLogic02&lt;ProcedureKickerJobContext&gt;} を
 * 1 クラスへフラット化したもの。処理順序・スナップショット取得タイミングは
 * 反コンパイルソースと同一:</p>
 *
 * <ol>
 *   <li>{@code setJobIdentifier}: jobRequestNo を
 *       vegaSysId#vegaJobnetId#vegaJobId に分解（不正なら BFTM1020 取得を中断）</li>
 *   <li>{@code getDefaultCmdParams}: <b>BFTM1020 からオプション一覧を取得</b>
 *       （{@code VEGA2CORE.Option} / {@link VegaOptionDao}）。
 *       SQL 文法エラーなら WARN({@code W_OPTION_LOOKUP_FAILED}) を出して null を返す</li>
 *   <li>{@code defaultContext = clone(context)} — <b>setDefaultCmdParams の前</b></li>
 *   <li>{@code setDefaultCmdParams}: BFTM1020 結果の
 *       {@code JOB_OPT_KEY=spName} を {@code JOB_OPT_VAL} で上書き。
 *       未知キーは ERROR({@code E_UNSUPPORTED_OPTION_KEY})</li>
 *   <li>{@code context.setParameter(setCommonParams(context))}: -po を剥離し
 *       parameterOverwrite を立てる</li>
 *   <li>{@code beforeContext = clone(context)}</li>
 *   <li>{@code setCmdParams}: -n / -nCancel を解析</li>
 *   <li>{@code afterContext = clone(context)}</li>
 *   <li>{@code addOverrideWarnigMessage}: before/after 比較で I_OPTION_OVERWRITTEN</li>
 *   <li>parameterOverwrite=TRUE なら resetMessages（I_OPTION_OVERWRITTEN を除去）</li>
 * </ol>
 *
 * <p><b>spName 設定ロジックは変更しない:</b> {@code -n} で上書きし、
 * {@code -nCancel} は defaultContext（BFTM1020 反映前）の spName へ戻す。
 * commons-cli は使用せず、{@code stopAtNonOption=true} と同じ挙動を自前解析で再現する。</p>
 *
 * @author HAIPING NIE
 */
public class ProcedureKickerPreLogic02Impl implements ProcedureKickerPreLogic02 {

    @Resource(name = "vegaExitCode")
    private ExitCode vegaExitCode;

    @Resource(name = "vegaOptionDao")
    private VegaOptionDao vegaOptionDao;

    /** VEGA2PreLogic02#defaultContext（setDefaultCmdParams 前に clone）。 */
    private JobContext defaultContext;

    private JobContext beforeContext;
    private JobContext afterContext;

    /**
     * 既定設定で {@link ProcedureKickerPreLogic02Impl} を生成する。
     */
    public ProcedureKickerPreLogic02Impl() {
    }

    /**
     * 既定オプション反映前のコンテキスト快照を返す。
     *
     * @return {@code setDefaultCmdParams} 実行前のコンテキスト
     */
    @Override
    public JobContext getDefaultContext() {
        return defaultContext;
    }

    /**
     * 既定オプション取得・引数解析の一連の前処理を実行する。
     *
     * <p>BFTM1020 からの既定 {@code spName} 取得、{@code -n} / {@code -nCancel} /
     * {@code -po} 解析、スナップショット比較による上書き警告を行う。</p>
     *
     * @param context ジョブ内で共有されるコンテキスト
     * @return 前処理結果（メッセージを保持）
     */
    @Override
    public BLogicResult execute(JobContext context) {
        List<Message> messages = new ArrayList<Message>();

        // ---- 1. setJobIdentifier ----
        boolean flg = setJobIdentifier(context);

        // ---- 2. getDefaultCmdParams（BFTM1020 / VEGA2CORE.Option）----
        //     元コードと同じく defaultContext スナップショットの「前」に取得する。
        List<Map<String, Object>> options = null;
        if (flg) {
            options = getDefaultCmdParams(context, messages);
        }

        // ---- 3. defaultContext = clone(context)（BFTM1020 反映の前！）----
        this.defaultContext = context.deepCopy();

        // ---- 4. setDefaultCmdParams（BFTM1020 の JOB_OPT_VAL を反映）----
        setDefaultCmdParams(options, context, messages);

        // ---- 5. setCommonParams（-po 剥離）----
        context.setParameter(setCommonParams(context));

        // ---- 6. beforeContext = clone(context) ----
        this.beforeContext = context.deepCopy();

        // ---- 7. setCmdParams ----
        setCmdParams(context, messages);

        // ---- 8. afterContext = clone(context) ----
        this.afterContext = context.deepCopy();

        // ---- 9. addOverrideWarnigMessage ----
        addOverrideWarnigMessage(messages);

        // ---- 10. resetMessages ----
        if (context.isParameterOverwrite()) {
            messages = resetMessages(messages);
        }

        return BLogicResult.byMessages(messages, vegaExitCode);
    }

    /** VEGA2PreLogic02#setJobIdentifier 相当。 */
    private boolean setJobIdentifier(JobContext context) {
        String teraJobReqNo = context.getJobRequestNo();
        if (teraJobReqNo == null) {
            return false;
        }
        String regex = "[0-9a-zA-Z]{1}[0-9a-zA-Z\\-\\_]+";
        if (teraJobReqNo.matches("^" + regex + "#" + regex + "#" + regex + "$")) {
            String[] parts = teraJobReqNo.split("#");
            context.setVegaSysId(parts[0]);
            context.setVegaJobnetId(parts[1]);
            context.setVegaJobId(parts[2]);
            return true;
        }
        return false;
    }

    /**
     * VEGA2PreLogic02#getDefaultCmdParams 相当。
     *
     * <p>{@code queryDAO.executeForMapList("VEGA2CORE.Option", context)} を
     * {@link VegaOptionDao#selectOptions}（jdbcManager 使用）で置換。元コードは
     * {@code BadSqlGrammarException} のみ捕捉して WARN({@code W_OPTION_LOOKUP_FAILED}) を出し、
     * それ以外の例外はそのまま throwing していた。</p>
     */
    private List<Map<String, Object>> getDefaultCmdParams(
            JobContext context, List<Message> messages) {
        try {
            return vegaOptionDao.selectOptions(
                    context.getVegaSysId(),
                    context.getVegaJobnetId(),
                    context.getVegaJobId());
        } catch (VegaOptionLookupException e) {
            if (e.isSyntaxError()) {
                // 元コードの BadSqlGrammarException に相当（SQLState クラス 42）
                addMessage(messages, MessageCodes.W_OPTION_LOOKUP_FAILED);
                return null;
            }
            // 元コードでは捕捉しない例外 → DataAccessException として呼び出し元へ
            throw new IllegalStateException("BFTM1020 からのオプション取得に失敗しました", e);
        }
    }

    /** ProcedureKickerPreLogic02#setDefaultCmdParams 相当。 */
    private void setDefaultCmdParams(List<Map<String, Object>> aList,
                                     JobContext context, List<Message> messages) {
        List<String> errorList = new ArrayList<String>();
        if (aList != null) {
            for (Map<String, Object> map : aList) {
                String optKey = (String) map.get("JOB_OPT_KEY");
                if ("spName".equals(optKey)) {
                    context.setSpName((String) map.get("JOB_OPT_VAL"));
                    continue;
                }
                errorList.add(optKey);
            }
        }
        if (!errorList.isEmpty()) {
            StringBuilder sb = new StringBuilder();
            for (String key : errorList) {
                sb.append(key).append(",");
            }
            addMessage(messages, MessageCodes.E_UNSUPPORTED_OPTION_KEY, sb.toString());
        }
    }

    /** VEGA2PreLogic02#setCommonParams 相当（-po を剥離）。 */
    private String[] setCommonParams(JobContext context) {
        List<String> params = new ArrayList<String>(Arrays.asList(context.getParameter()));
        if (params.remove("-po")) {
            context.setParameterOverwrite(true);
        }
        return params.toArray(new String[0]);
    }

    /**
     * ProcedureKickerPreLogic02#setCmdParams 相当。
     * commons-cli の {@code BasicParser.parse(opts, param, true)} と同じ:
     * 非オプショントークンで解析を停止し、残りを位置引数として E_POSITIONAL_ARGUMENT を出す。
     */
    private void setCmdParams(JobContext context, List<Message> messages) {
        List<String> params = new ArrayList<String>(Arrays.asList(context.getParameter()));

        String overwritten = null;
        boolean cancel = false;
        boolean parseError = false;
        String positionalArg = null;

        int i = 0;
        while (i < params.size()) {
            String token = params.get(i);
            if (!token.startsWith("-")) {
                // stopAtNonOption = true
                positionalArg = token;
                break;
            }
            if ("-n".equals(token) || "--spName".equals(token)) {
                if (i + 1 >= params.size()) {
                    parseError = true;
                    break;
                }
                overwritten = params.get(i + 1);
                i += 2;
            } else if ("-nCancel".equals(token) || "--spNameCancel".equals(token)) {
                cancel = true;
                i++;
            } else {
                parseError = true;
                break;
            }
        }

        if (positionalArg != null) {
            addMessage(messages, MessageCodes.E_POSITIONAL_ARGUMENT, positionalArg);
        }
        if (parseError) {
            addMessage(messages, MessageCodes.E_INVALID_OPTION);
        }

        // 反コンパイルソースと同じ順序: -n の適用 → -nCancel の適用（後者が勝つ）
        if (overwritten != null) {
            context.setSpName(overwritten);
        }
        if (cancel) {
            context.setSpName(defaultContext == null ? null
                    : defaultContext.getSpName());
        }
    }

    /** VEGA2PreLogic02#addOverrideWarnigMessage 相当（spName のみを比較）。 */
    private void addOverrideWarnigMessage(List<Message> messages) {
        String before = beforeContext == null ? null : beforeContext.getSpName();
        String after = afterContext == null ? null : afterContext.getSpName();
        if (equal(before, after)) {
            return;
        }
        StringBuilder stb = new StringBuilder();
        stb.append("spName(-n):").append(before).append("\u21d2").append(after);
        addMessage(messages, MessageCodes.I_OPTION_OVERWRITTEN, stb.toString());
    }

    /** VEGA2PreLogic02#resetMessages 相当。 */
    private List<Message> resetMessages(List<Message> messages) {
        List<Message> filtered = new ArrayList<Message>();
        for (Message m : messages) {
            if (!MessageCodes.I_OPTION_OVERWRITTEN.equals(m.getMessageCode())
                    && !MessageCodes.I_OPTION_OVERWRITTEN_ALT.equals(m.getMessageCode())) {
                filtered.add(m);
            }
        }
        return filtered;
    }

    private static boolean equal(Object a, Object b) {
        return a == null ? b == null : a.equals(b);
    }

    private static void addMessage(List<Message> messages, String code,
                                   Object... values) {
        messages.add(new Message(code, values));
    }
}
