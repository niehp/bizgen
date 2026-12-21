/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.application.web.procedureKicker;

import com.biz_integral.foundation.core.message.Message;
import com.biz_integral.extension.batch.support.BatchContext;
import com.biz_integral.extension.batch.support.BatchStatus;
import com.biz_integral.extension.batch.support.BatchSupport;
import com.biz_integral.service.batch.JobApplicationRuntimeException;
import javax.annotation.Resource;

import com.biz_integral.biz.p01vega.domain.logic.procedureKicker.ProcedureKickerBLogic;
import com.biz_integral.biz.p01vega.core.dto.BLogicResult;
import com.biz_integral.biz.p01vega.core.dto.JobContext;
import com.biz_integral.biz.p01vega.core.logging.MonitorLogger;
import com.biz_integral.biz.p01vega.core.message.MessageCodes;
import com.biz_integral.biz.p01vega.core.support.BLogicResultHandler;
import com.biz_integral.biz.p01vega.core.support.BatchStatusMapper;
import com.biz_integral.biz.p01vega.core.support.ExitCodeResolver;
import com.biz_integral.biz.p01vega.core.support.JobStatus;
import com.biz_integral.biz.p01vega.core.support.ReturnCode;
import com.biz_integral.biz.p01vega.core.support.SupportProcessor;

/**
 * ProcedureKicker を biz job 框架の 1 job として実装する。
 *
 * <p>framework の契約:</p>
 * <ul>
 *   <li>{@code BatchSupport.execute(BatchContext)} を実装し {@link BatchStatus} を返す</li>
 *   <li>{@code ApplicationRuntimeException} は ERROR、それ以外の Throwable は FATAL となる</li>
 * </ul>
 *
 * <p>コンポーネント構成:</p>
 * <p>この job が使用する Logic / BLogic / ExitCode / メッセージは
 * すべて {@code @Resource} フィールド注入で解決される（framework の
 * {@code BizJobSchedulerManagerImpl} と同じ流儀）。dicon 側では {@code <property>} に
 * リテラル設定のみを書き、コンポーネント参照は書かない。job 自身も dicon に明示登録し、
 * framework は job 定義の {@code componentClassName} から
 * {@code SingletonS2Container.getComponent(Class)} でこのインスタンスを取得する。</p>
 *
 * <p>トランザクションについて:</p>
 * <p>DB アクセスは BLogic / DAO が biz の {@code jdbcManager} 経由で行い、
 * commit / rollback は framework のトランザクション管理に委譲する。
 * 自前の Connection 取得・クローズは行わない。返却する {@link BatchStatus} は
 * 処理結果の報告のみに使用する。</p>
 *
 * <p>処理フロー:</p>
 * <ol>
 *   <li>BatchContext からパラメータを解析し JobContext を生成</li>
 *   <li>dicon で設定された PreLogic チェーンで検証</li>
 *   <li>検証失敗時は JobApplicationRuntimeException を投げて ERROR にする</li>
 *   <li>BLogic が jdbcManager.callBySql で SP を呼び、5 つの OUT を JobContext へ書き戻す</li>
 *   <li>結果ハンドラが ReturnCode を JobStatus.State / jobExitCode へ反映
 *       （VEGA2: StandardBLogicResultHandler の 4 分派）</li>
 *   <li>終了コード二次判定が exitCode を 3 段階に分けて監視ログを出力
 *       （VEGA2: VEGA2TerasolunaLogger 相当。BFTL1010 書込と System.exit は framework 委譲のため省略）</li>
 *   <li>returnCd を BatchStatus へマップして返す</li>
 *   <li>dicon で設定された PostLogic チェーンを実行</li>
 * </ol>
 *
 * @author HAIPING NIE
 */
public class ProcedureKickerJob implements BatchSupport {

    /**
     * 既定依存で {@link ProcedureKickerJob} を生成する。
     * 各依存は framework の {@code @Resource} 注入で解決される。
     */
    public ProcedureKickerJob() {
    }

    /** SQL 構文エラー時に ProcedureKickerBLogic が付与するメッセージコード。 */
    private static final String SQL_ERROR_MESSAGE = MessageCodes.E_SQL_ERROR;

    // ---- @Resource で注入される依存（framework の BizJobSchedulerManagerImpl と同じ流儀）----
    @Resource(name = "preProcessor")
    private SupportProcessor preProcessor;

    @Resource(name = "postProcessor")
    private SupportProcessor postProcessor;

    @Resource(name = "procedureKickerBLogic")
    private ProcedureKickerBLogic procedureKickerBLogic;

    @Resource(name = "batchStatusMapper")
    private BatchStatusMapper batchStatusMapper;

    @Resource(name = "exitCodeResolver")
    private ExitCodeResolver exitCodeResolver;

    @Resource(name = "monitorLogger")
    private MonitorLogger monitorLogger;

    /**
     * biz job として処理を実行する（{@link BatchSupport} 契約）。
     *
     * <p>実行中に {@link RuntimeException} が発生した場合は Job 例外ログを出力してから
     * 再スローする。最終的な {@link BatchStatus} の決定は framework に委譲する。</p>
     *
     * @param context biz job の実行コンテキスト
     * @return 処理結果のバッチステータス
     */
    @Override
    public BatchStatus execute(BatchContext context) {
        try {
            return doExecute(context);
        } catch (RuntimeException e) {
            // VEGA2JobExceptionHandler#writeErrorLog 相当:
            // errorLog（スタック付き）+ monitoringLog（的代码付き）へ Job 例外を出力してから再投げる。
            // framework 側が BatchStatus.ERROR / FATAL を決定するため、ここでは状態を変えない。
            if (monitorLogger != null) {
                monitorLogger.logJobException(e, MessageCodes.E_JOB_EXCEPTION,
                        new Object[0]);
            }
            throw e;
        }
    }

    private BatchStatus doExecute(BatchContext context) {
        // ---- 1. パラメータ解析 ----
        JobContext jobContext = BatchParameterResolver.resolve(context);

        // ---- 1a. 監視ログ: ジョブ開始（VEGA2: VEGA9901 / beforeWriteStartLogAdvice 相当）----
        if (monitorLogger != null) {
            monitorLogger.logJobStart();
        }

        // ---- 2. 前処理（dicon 設定の PreLogic チェーン）----
        JobStatus jobStatus = new JobStatus();
        jobStatus.setJobState(JobStatus.State.STARTED);
        BLogicResult preResult = preProcessor.process(jobContext, jobStatus);
        if (preResult != null) {
            logMessages(preResult);
        }
        if (!jobStatus.isContinue()) {
            // 検証失敗: framework に ERROR として伝える（DB アクセス前に終了）
            String messageId = firstErrorMessage(preResult);
            throw new JobApplicationRuntimeException(
                    messageId != null ? messageId : MessageCodes.E_INVALID_OPTION);
        }

        // ---- 3. 業務処理（BLogic が jdbcManager で SP を呼び出し、OUT を書き戻す）----
        //      トランザクション（commit / rollback）は framework に委譲する。
        BLogicResult result = procedureKickerBLogic.execute(jobContext);
        // ---- 3a. 結果ハンドラ（VEGA2: StandardBLogicResultHandler 4 分派）----
        BLogicResultHandler.handle(jobStatus, result);
        logMessages(result);
        // ---- 3b. 終了コード二次判定（VEGA2: VEGA2TerasolunaLogger 3 段階分け）----
        //      warnFlg は BFTL1010 書込失敗フラグ。biz 側は BFTL1010 を書かないため false。
        if (exitCodeResolver != null) {
            exitCodeResolver.resolve(jobStatus, jobContext.getReturnCd(), false);
        }

        // ---- 4. 結果マッピング ----
        // SQL エラーは BLogicResult 内の E_SQL_ERROR で判定（returnCd=0 の成功化を防ぐ）
        if (isSqlError(result)) {
            return BatchStatus.FATAL;
        }

        BatchStatus status;
        if (jobContext.getReturnCd() == 0
                && result.getReturnCode() == ReturnCode.NORMAL_CONTINUE) {
            status = BatchStatus.SUCCESS;
        } else {
            status = batchStatusMapper.map(jobContext.getReturnCd());
        }

        // ---- 5. 後処理（dicon 設定の PostLogic チェーン）----
        if (postProcessor != null && postProcessor.size() > 0) {
            BLogicResult postResult = postProcessor.process(jobContext, jobStatus);
            if (postResult != null) {
                logMessages(postResult);
            }
        }

        return status;
    }

    private static boolean isSqlError(BLogicResult result) {
        if (result == null) {
            return true;
        }
        for (Message message : result.getMessages()) {
            if (SQL_ERROR_MESSAGE.equals(message.getMessageCode())) {
                return true;
            }
        }
        return false;
    }

    private static String firstErrorMessage(BLogicResult result) {
        if (result == null) {
            return null;
        }
        for (Message message : result.getMessages()) {
            if (MessageCodes.GROUP_ERROR.equals(
                    MessageCodes.levelOf(message.getMessageCode()))) {
                return message.getMessageCode();
            }
        }
        return null;
    }

    /**
     * BLogicResult のメッセージを biz 規約の監視ログへ出力する。
     * レベル判定・本文解決は {@link MonitorLogger} に委譲する（旧 {@code java.util.logging} を廃止）。
     */
    private void logMessages(BLogicResult result) {
        if (monitorLogger != null) {
            monitorLogger.logResult(result);
        }
    }
}
