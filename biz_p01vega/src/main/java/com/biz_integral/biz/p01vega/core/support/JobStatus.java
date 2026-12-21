/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.support;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * ジョブ状態（terasoluna-batch JobStatus 相当）。
 *
 * <p>反コンパイルソースでは collected / commitCount / ResultCounter の
 * カウンタがすべて素の int だが、これは worker スレッドが 1 つである
 * という前提が成り立つため。ここでも同じ前提で実装する。</p>
 *
 * @author HAIPING NIE
 */
public final class JobStatus {

    /**
     * 初期状態（{@code SUBMITTED}）のジョブ状態を生成する。
     */
    public JobStatus() {
    }

    /**
     * ジョブの状態を表す列挙型。
     *
     * <p>{@link #isEndStatus()} が {@code true} を返す状態は終了状態を表す。</p>
     */
    public enum State {
        /** 投入済み（未実行）。 */
        SUBMITTED(false),
        /** 実行中。 */
        STARTED(false),
        /** 再実行中。 */
        RESTARTED(false),
        /** 正常終了。 */
        ENDING_NORMALLY(true),
        /** 異常終了。 */
        ENDING_ABNORMALLY(true),
        /** グレースフル shutdown で中断。 */
        INTERRUPTED_FOR_GRACEFUL_SHUTDOWN(false),
        /** 即時 shutdown で中断。 */
        INTERRUPTED_FOR_IMMEDIATE_SHUTDOWN(false),
        /** 中断保留中。 */
        SUSPENDING(true);

        /** 終了状態かどうかを表すフラグ。 */
        private final boolean endStatus;

        State(boolean endStatus) {
            this.endStatus = endStatus;
        }

        /**
         * 終了状態を表すかどうかを返す。
         *
         * @return 終了状態なら {@code true}
         */
        public boolean isEndStatus() {
            return endStatus;
        }
    }

    private State jobState = State.SUBMITTED;
    private Integer jobExitCode;
    private int collected;
    private int commitCount;
    private int normalContinueCount;
    private int errorContinueCount;
    private final List<JobStatus> childJobStatusList =
            Collections.synchronizedList(new ArrayList<JobStatus>());

    /**
     * 現在のジョブ状態を返す。
     *
     * @return ジョブ状態
     */
    public State getJobState() { return jobState; }

    /**
     * ジョブ状態を設定する。
     *
     * @param jobState 設定するジョブ状態
     */
    public void setJobState(State jobState) { this.jobState = jobState; }

    /**
     * ジョブ終了コードを返す。
     *
     * @return ジョブ終了コード（未設定なら {@code null}）
     */
    public Integer getJobExitCode() { return jobExitCode; }

    /**
     * ジョブ終了コードを設定する。
     *
     * @param jobExitCode 設定するジョブ終了コード
     */
    public void setJobExitCode(Integer jobExitCode) { this.jobExitCode = jobExitCode; }

    /**
     * 収集済み件数を返す。
     *
     * @return 収集済み件数
     */
    public int getCollected() { return collected; }

    /**
     * 収集済み件数を 1 増やす（worker スレッドが 1 つである前提で同期しない）。
     */
    public void incrementCollected() { this.collected++; }

    /**
     * コミット済み件数を返す。
     *
     * @return コミット済み件数
     */
    public int getCommitCount() { return commitCount; }

    /**
     * コミット済み件数を 1 増やす。
     */
    public void incrementCommitCount() { this.commitCount++; }

    /**
     * 正常継続のカウントを返す。
     *
     * @return 正常継続カウント
     */
    public int getNormalContinueCount() { return normalContinueCount; }

    /**
     * 異常継続のカウントを返す。
     *
     * @return 異常継続カウント
     */
    public int getErrorContinueCount() { return errorContinueCount; }

    /**
     * BLogic の結果をカウントする（{@code ResultCounter#count} 相当）。
     *
     * <p>{@code NORMAL_CONTINUE} は正常継続、{@code ERROR_CONTINUE} は異常継続の
     * カウントをそれぞれ 1 増やす。終了コードは計上しない。</p>
     *
     * @param returnCode 計上する処理結果コード
     */
    public void countBLogic(ReturnCode returnCode) {
        if (returnCode == ReturnCode.NORMAL_CONTINUE) {
            this.normalContinueCount++;
        } else if (returnCode == ReturnCode.ERROR_CONTINUE) {
            this.errorContinueCount++;
        }
    }

    /**
     * 処理を継続すべき状態かどうかを返す。
     *
     * @return 終了状態でなければ {@code true}
     */
    public boolean isContinue() {
        return !jobState.isEndStatus();
    }

    /**
     * 実行中（{@code STARTED} または {@code RESTARTED}）かどうかを返す。
     *
     * @return 実行中なら {@code true}
     */
    public boolean isExecuting() {
        return jobState == State.STARTED || jobState == State.RESTARTED;
    }

    /**
     * 正常系の状態かどうかを返す。
     *
     * @return 実行中／正常終了／グレースフルshutdown なら {@code true}
     */
    public boolean isNormallyState() {
        return isExecuting()
                || jobState == State.ENDING_NORMALLY
                || jobState == State.INTERRUPTED_FOR_GRACEFUL_SHUTDOWN;
    }

    /**
     * 即時 shutdown で中断されたかどうかを返す。
     *
     * @return {@code INTERRUPTED_FOR_IMMEDIATE_SHUTDOWN} なら {@code true}
     */
    public boolean isShutdownImmediate() {
        return jobState == State.INTERRUPTED_FOR_IMMEDIATE_SHUTDOWN;
    }

    /**
     * グレースフル shutdown で中断されたかどうかを返す。
     *
     * @return {@code INTERRUPTED_FOR_GRACEFUL_SHUTDOWN} なら {@code true}
     */
    public boolean isShutdownGraceful() {
        return jobState == State.INTERRUPTED_FOR_GRACEFUL_SHUTDOWN;
    }

    /**
     * ジョブを中断（{@code SUSPENDING}）状態へ遷移させる。
     */
    public void suspend() {
        setJobState(State.SUSPENDING);
    }

    /**
     * 子ジョブの状態を追加する（{@link #summarize()} で親へマージされる）。
     *
     * @param child 追加する子ジョブ状態
     */
    public void addChild(JobStatus child) {
        childJobStatusList.add(child);
    }

    /**
     * 子ジョブ状態の一覧を返す（同期リスト）。
     *
     * @return 子ジョブ状態一覧
     */
    public List<JobStatus> getChildJobStatusList() {
        return childJobStatusList;
    }

    /**
     * 子ジョブの状態を親へ再帰的にマージする（{@code StandardJobStatusSummarizer} 相当）。
     *
     * <p>状態は {@code ordinal} が大きい方を優先し、同状態では終了コードの大きい方を採用する。</p>
     */
    public void summarize() {
        for (JobStatus child : childJobStatusList) {
            child.summarize();
            if (jobState.ordinal() < child.getJobState().ordinal()) {
                setJobState(child.getJobState());
                setJobExitCode(child.getJobExitCode());
            } else if (jobState.ordinal() == child.getJobState().ordinal()
                    && child.getJobExitCode() != null) {
                if (jobExitCode == null
                        || jobExitCode.intValue() < child.getJobExitCode().intValue()) {
                    setJobExitCode(child.getJobExitCode());
                }
            }
        }
    }

    /**
     * 主要カウンタの文字列表現を返す。
     *
     * @return ジョブ状態の文字列表現
     */
    @Override
    public String toString() {
        return "JobStatus{state=" + jobState
                + ", jobExitCode=" + jobExitCode
                + ", collected=" + collected
                + ", normal=" + normalContinueCount
                + ", error=" + errorContinueCount + "}";
    }
}
