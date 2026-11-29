package com.walk_nie.bizgen.agent.agent;

import com.walk_nie.bizgen.agent.llm.LlmMessage;
import com.walk_nie.bizgen.agent.llm.LlmRequest;
import com.walk_nie.bizgen.agent.llm.LlmResponse;
import com.walk_nie.bizgen.agent.llm.ToolCallExtractor;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * マルチターン Agent ループ。1 ターンごとに LLM を呼び、
 * tool_calls が来たら「登録済みツールだけ」を実行して結果を role=tool で返す。
 *
 * ループ回数・ツール呼び出し回数・同一呼び出しの連続回数はすべてコード側で制限し、
 * 14B モデルが暴走しても無限ループにならないようにする。
 */
public final class AgentLoop {

    /** 共通の最終ターン指示。SQL のように出力形式が固定される場合は個別指定する。 */
    private static final String DEFAULT_FINAL_INSTRUCTION =
            "情報収集は終了しました。ツールは呼ばず、これまでに取得した情報だけを根拠に最終成果物を出力してください。";

    private final ToolRegistry registry;
    private final AgentContext context;
    private final int maxRounds;
    private final int maxToolCalls;
    private final int maxSameCall;
    private final boolean finalizeOnLastRound;
    private final String finalInstruction;

    public AgentLoop(ToolRegistry registry, AgentContext context) {
        this(registry, context,
                context.config().agentMaxRounds(),
                context.config().agentMaxToolCalls(),
                context.config().agentMaxSameCall());
    }

    public AgentLoop(ToolRegistry registry, AgentContext context,
                     int maxRounds, int maxToolCalls, int maxSameCall) {
        this(registry, context, maxRounds, maxToolCalls, maxSameCall,
                true, DEFAULT_FINAL_INSTRUCTION);
    }

    public AgentLoop(ToolRegistry registry, AgentContext context, String finalInstruction) {
        this(registry, context,
                context.config().agentMaxRounds(),
                context.config().agentMaxToolCalls(),
                context.config().agentMaxSameCall(),
                true, finalInstruction);
    }

    public AgentLoop(ToolRegistry registry, AgentContext context,
                     int maxRounds, int maxToolCalls, int maxSameCall,
                     boolean finalizeOnLastRound, String finalInstruction) {
        this.registry = registry;
        this.context = context;
        this.maxRounds = maxRounds;
        this.maxToolCalls = maxToolCalls;
        this.maxSameCall = maxSameCall;
        this.finalizeOnLastRound = finalizeOnLastRound;
        this.finalInstruction = finalInstruction == null || finalInstruction.trim().isEmpty()
                ? DEFAULT_FINAL_INSTRUCTION : finalInstruction;
    }

    public ToolRegistry registry() {
        return registry;
    }

    public LlmRequest lastRequest() {
        return lastRequest;
    }

    private LlmRequest lastRequest;

    public AgentResult run(String systemPrompt, String userPrompt) {
        AgentState state = new AgentState(systemPrompt, userPrompt);
        Map<String, Integer> callCounts = new HashMap<String, Integer>();

        for (int round = 1; round <= maxRounds; round++) {
            state.startRound();
            state.assertPhase(round == 1 ? AgentState.Phase.INIT : AgentState.Phase.TOOL_EXECUTED);
            state.advance(AgentState.Phase.THINKING);

            // 最終ターンはコード側でツールを外し、モデルに最終成果物だけを書かせる。
            // これにより「tool_calls が延々と続いて最大ターン数で失敗」を構造的に防ぐ。
            boolean finalizing = finalizeOnLastRound && round == maxRounds;
            List<LlmMessage> requestMessages = state.messages();
            if (finalizing) {
                requestMessages = new ArrayList<LlmMessage>(requestMessages);
                requestMessages.add(LlmMessage.user(finalInstruction));
            }
            LlmRequest request = new LlmRequest(
                    context.config().model(),
                    requestMessages,
                    context.config().temperature(),
                    context.config().maxTokens(),
                    context.config().seed(),
                    finalizing ? Collections.<ToolDefinition>emptyList() : registry.definitions(),
                    finalizing ? "none" : context.config().toolChoice());
            this.lastRequest = request;
            LlmResponse response = context.llm().chat(request);

            // Qwen2.5-Coder 等は tool 呼び出しを content のテキストとして出すことがある。
            // structured な tool_calls が無い場合だけ、既知形式を保守的に復元する。
            LlmResponse effective = response;
            String recoveryWarning = "";
            if (!response.hasToolCalls() && context.config().toolCallRecovery() && !finalizing) {
                ToolCallExtractor.Result recovered = ToolCallExtractor.extract(response.content());
                if (!recovered.calls().isEmpty()) {
                    effective = new LlmResponse(recovered.remainingContent(), response.finishReason(),
                            response.promptTokens(), response.completionTokens(), recovered.calls());
                    recoveryWarning = recovered.warning();
                } else {
                    recoveryWarning = recovered.suspicion();
                }
            }

            AgentTrace trace = new AgentTrace(round, effective.content(), effective.finishReason(),
                    effective.promptTokens(), effective.completionTokens());
            if (finalizing && effective.hasToolCalls()) {
                // ツール定義を渡していない最終ターンで tool_calls が来ても実行しない。
                // content に SQL 等が書かれていれば最終回答として採用する。
                for (ToolCall ignored : effective.toolCalls()) {
                    trace.add(ToolResult.fail(ignored, "最終ターンのためツール呼び出しを無視しました"));
                }
                effective = new LlmResponse(effective.content(), "stop",
                        effective.promptTokens(), effective.completionTokens());
                recoveryWarning = recoveryWarning.isEmpty()
                        ? "最終ターンではツール呼び出しを無視しました" : recoveryWarning;
            }
            if (finalizing && effective.content().trim().isEmpty()) {
                recoveryWarning = recoveryWarning.isEmpty()
                        ? "最終ターンに最終成果物が出力されませんでした" : recoveryWarning;
            }
            trace.setRecoveryWarning(recoveryWarning);

            if (!effective.hasToolCalls()) {
                state.addMessage(LlmMessage.assistant(effective.content()));
                state.addTrace(trace);
                state.setFinalAnswer(effective.content());
                state.advance(AgentState.Phase.FINAL);
                return new AgentResult(state, true);
            }

            state.addMessage(LlmMessage.assistantWithTools(effective.content(), effective.toolCalls()));

            for (ToolCall call : effective.toolCalls()) {
                String signature = call.describe();
                int count = increment(callCounts, signature);
                if (count > maxSameCall) {
                    trace.add(ToolResult.fail(call, "同一ツール呼び出しが " + count
                            + " 回繰り返されたため停止しました"));
                    state.addTrace(trace);
                    state.setError("Agent ループを停止しました: 同一呼び出しの繰り返し (" + signature + ")");
                    state.advance(AgentState.Phase.FAILED);
                    return new AgentResult(state, false);
                }
                if (state.toolCallCount() + 1 > maxToolCalls) {
                    trace.add(ToolResult.fail(call, "ツール呼び出し上限 " + maxToolCalls + " に達しました"));
                    state.addTrace(trace);
                    state.setError("Agent ループを停止しました: ツール呼び出し上限に達しました");
                    state.advance(AgentState.Phase.FAILED);
                    return new AgentResult(state, false);
                }
                ToolResult result = registry.execute(call, context);
                trace.add(result);
                state.addMessage(LlmMessage.tool(call.id(), result.toPromptText()));
                state.countToolCalls(1);
            }
            state.addTrace(trace);
            state.advance(AgentState.Phase.TOOL_EXECUTED);
        }

        state.setError("Agent ループを停止しました: 最大ターン数 " + maxRounds + " に達しました");
        state.advance(AgentState.Phase.FAILED);
        return new AgentResult(state, false);
    }

    private static int increment(Map<String, Integer> counts, String key) {
        int value = counts.containsKey(key) ? counts.get(key) : 0;
        value++;
        counts.put(key, value);
        return value;
    }
}
