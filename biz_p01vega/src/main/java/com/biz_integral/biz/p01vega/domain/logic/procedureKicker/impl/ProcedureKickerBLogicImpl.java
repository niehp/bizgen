/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.domain.logic.procedureKicker.impl;

import com.biz_integral.foundation.core.message.Message;
import org.seasar.extension.jdbc.JdbcManager;
import org.seasar.framework.exception.SQLRuntimeException;
import com.biz_integral.biz.p01vega.domain.logic.procedureKicker.ProcedureKickerBLogic;
import java.sql.Timestamp;
import javax.annotation.Resource;

import com.biz_integral.biz.p01vega.domain.dto.procedureKicker.ProcedureKickerParams;
import com.biz_integral.biz.p01vega.core.dto.BLogicResult;
import com.biz_integral.biz.p01vega.core.dto.JobContext;
import com.biz_integral.biz.p01vega.core.logging.MonitorLogger;
import com.biz_integral.biz.p01vega.core.message.MessageAccessor;
import com.biz_integral.biz.p01vega.core.message.MessageCodes;
import com.biz_integral.biz.p01vega.core.support.ReturnCode;

/**
 * {@link ProcedureKickerBLogic} の実装（旧 {@code core.ProcedureKickerBLogic} を移動）。
 *
 * <p>ストアドプロシージャ呼び出し（ProcedureKickerBLogic 相当）。
 * biz の {@link JdbcManager#callBySql} で 4 IN + 5 OUT を呼び出し、
 * OUT を {@link ProcedureKickerParams} から JobContext へ書き戻す。</p>
 *
 * <p>トランザクションは framework（jdbcManager）に委譲するため、自前の
 * Connection / commit / rollback は行わない。設定（SQL テンプレート・判定しきい値・
 * ExitCode・メッセージ）は dicon の {@code <property>} および {@code @Resource} から注入される。</p>
 *
 * <p>監視ログは {@link MonitorLogger} 経由で biz 規約（{@code BizLogger} /
 * {@code biz.log.batch}）に従い出力する。VEGA2 の {@code logger.info(start/end)}、
 * {@code logger.error(SQL 文法エラー)}、{@code logger.warn(msgid 未設定)} に相当する。</p>
 *
 * @author HAIPING NIE
 */
public class ProcedureKickerBLogicImpl implements ProcedureKickerBLogic {

    private String procedureSql = "{ call %s(?,?,?,?,?,?,?,?,?) }";
    private int returnCdWarn = 100;
    private int returnCdAppErrorContinue = 200;
    private int returnCdAppError = 300;

    /** framework の dicon が提供する jdbcManager（@Resource で注入）。 */
    @Resource(name = "jdbcManager")
    private JdbcManager jdbcManager;

    @Resource(name = "vegaMessages")
    private MessageAccessor vegaMessages;

    /** biz 規約の監視ログ出力（@Resource で注入）。 */
    @Resource(name = "monitorLogger")
    private MonitorLogger monitorLogger;

    /**
     * 既定設定で {@link ProcedureKickerBLogicImpl} を生成する。
     */
    public ProcedureKickerBLogicImpl() {
    }

    /**
     * ストアドプロシージャ呼び出し SQL テンプレートを設定する。
     *
     * @param procedureSql {@code %s} をプロシージャ名に置換する呼び出し文
     */
    public void setProcedureSql(String procedureSql) {
        this.procedureSql = procedureSql;
    }

    /**
     * 警告判定のリターンコードしきい値を設定する。
     *
     * @param returnCdWarn 警告しきい値
     */
    public void setReturnCdWarn(int returnCdWarn) {
        this.returnCdWarn = returnCdWarn;
    }

    /**
     * アプリケーションエラー継続のリターンコードしきい値を設定する。
     *
     * @param returnCdAppErrorContinue エラー継続しきい値
     */
    public void setReturnCdAppErrorContinue(int returnCdAppErrorContinue) {
        this.returnCdAppErrorContinue = returnCdAppErrorContinue;
    }

    /**
     * アプリケーションエラーのリターンコードしきい値を設定する。
     *
     * @param returnCdAppError エラーしきい値
     */
    public void setReturnCdAppError(int returnCdAppError) {
        this.returnCdAppError = returnCdAppError;
    }

    /**
     * ストアドプロシージャを呼び出し、OUT パラメータをコンテキストへ書き戻す。
     *
     * <p>SQL 失敗時は {@link MessageCodes#E_SQL_ERROR} を付与した {@code ERROR_END}
     * 結果を返す（例外は投げない）。</p>
     *
     * @param context ジョブ内で共有されるコンテキスト
     * @return 業務処理結果
     */
    @Override
    public BLogicResult execute(JobContext context) {
        String spName = context.getSpName();

        // ---- 監視ログ: 処理開始（VEGA2 の "BLogic start" 相当）----
        if (monitorLogger != null) {
            monitorLogger.logStart(spName);
        }

        String sql = String.format(procedureSql, spName);
        ProcedureKickerParams params = toParams(context);
        try {
            // OUT は @Out 付きフィールドへ execute() 後に書き戻される
            jdbcManager.callBySql(sql, params).execute();
        } catch (SQLRuntimeException e) {
            // BadSqlGrammarException 相当（framework の SQLExceptionTranslator を通過）
            // VEGA2 の logger.error(..., cause) 相当を監視ログへ出力
            if (monitorLogger != null) {
                monitorLogger.logError(e, MessageCodes.E_SQL_ERROR, spName);
            }
            // VEGA2 はここで getExitCode("ENDING_WITH_APP_ERROR")（= vega2.exit.app_error,
            // SP 判定と同目盛り）を jobExitCode に設定する。biz 側の ExitCode は
            // framework 終了コード（8）を保持するため、ここでは SP 判定と同目盛りの
            // returnCdAppError（既定 300）を使い、二次判定での段階分けを整合させる。
            BLogicResult result = new BLogicResult(
                    ReturnCode.ERROR_END, Integer.valueOf(returnCdAppError));
            result.addMessage(new Message(MessageCodes.E_SQL_ERROR, new Object[]{spName}));
            return result;
        }

        fromParams(params, context);
        BLogicResult result = classify(context, spName);

        // ---- 監視ログ: 処理終了（VEGA2 の "BLogic end. Status = ..." 相当）----
        if (monitorLogger != null) {
            monitorLogger.logEnd(spName, result.getReturnCode().name()
                    + "(exit=" + result.getJobExitCode() + ")");
        }
        return result;
    }

    /** JobContext → パラメータ Bean（4 IN）。 */
    private ProcedureKickerParams toParams(JobContext context) {
        ProcedureKickerParams p = new ProcedureKickerParams();
        p.setSysId(context.getVegaSysId());
        p.setJobnetId(context.getVegaJobnetId());
        p.setJobId(context.getVegaJobId());
        p.setAuditTStamp(new Timestamp(System.currentTimeMillis()));
        return p;
    }

    /** パラメータ Bean（5 OUT）→ JobContext。getParams 相当。 */
    private void fromParams(ProcedureKickerParams p, JobContext context) {
        context.setReturnCd(p.getReturnCd() == null ? 0 : p.getReturnCd());
        String msgCd = p.getMsgCd();
        context.setMsgid(msgCd == null ? null : msgCd.trim());
        context.setMsgval(p.getMsgVal());
        context.setProcstep(p.getProcStep());
        context.setErrkey(p.getErrKey());
    }

    /** 4 段階の returnCd 判定（ProcedureKickerBLogic.execute の if/else 相当）。 */
    private BLogicResult classify(JobContext context, String spName) {
        int rc = context.getReturnCd();

        BLogicResult result;
        if (rc < returnCdWarn) {
            result = new BLogicResult(ReturnCode.NORMAL_CONTINUE, rc);
            // SP が msgCd を返した場合はそのコードをそのまま使用（biz 規約のコードを想定）。
            // 未設定なら INFO の既定コード。
            String code = context.getMsgid() != null
                    ? context.getMsgid() : MessageCodes.I_NORMAL_END;
            result.addMessage(new Message(code, new Object[]{context.getMsgid()}));
        } else if (rc < returnCdAppErrorContinue) {
            result = new BLogicResult(ReturnCode.ERROR_CONTINUE, rc);
            addWarnOrError(result, context, spName, MessageCodes.W_BUSINESS_WARNING);
        } else if (rc < returnCdAppError) {
            result = new BLogicResult(ReturnCode.ERROR_CONTINUE, rc);
            addWarnOrError(result, context, spName, MessageCodes.W_BUSINESS_WARNING);
        } else {
            result = new BLogicResult(ReturnCode.ERROR_END, rc);
            String code = context.getMsgid() != null
                    ? context.getMsgid() : MessageCodes.E_BUSINESS_ERROR;
            result.addMessage(new Message(code, new Object[]{
                    spName, context.getMsgval(),
                    context.getProcstep(), context.getErrkey()}));
            warnIfMsgCdNotSet(context, spName);
        }
        return result;
    }

    private void addWarnOrError(BLogicResult result, JobContext context,
                                String spName, String defaultCode) {
        String code = context.getMsgid() != null ? context.getMsgid() : defaultCode;
        result.addMessage(new Message(code, new Object[]{spName, context.getMsgval()}));
        warnIfMsgCdNotSet(context, spName);
    }

    /** VEGA2 の {@code logger.warn("...メッセージコードが設定されていません。")} 相当。 */
    private void warnIfMsgCdNotSet(JobContext context, String spName) {
        if (context.getMsgid() == null && monitorLogger != null) {
            monitorLogger.log(new Message(MessageCodes.W_MSGCD_NOT_SET,
                    new Object[]{spName}));
        }
    }

    /**
     * メッセージ本文の解決に使用する {@link MessageAccessor} を返す。
     *
     * @return メッセージ-accessor
     */
    public MessageAccessor getMessages() {
        return vegaMessages;
    }
}
