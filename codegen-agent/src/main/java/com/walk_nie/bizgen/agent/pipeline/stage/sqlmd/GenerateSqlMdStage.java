package com.walk_nie.bizgen.agent.pipeline.stage.sqlmd;

import com.walk_nie.bizgen.agent.generator.sqlmd.SqlMdState;
import com.walk_nie.bizgen.agent.generator.sqlmd.SqlShapeGate;
import com.walk_nie.bizgen.agent.llm.LlmRequest;
import com.walk_nie.bizgen.agent.llm.LlmResponse;
import com.walk_nie.bizgen.agent.pipeline.PipelineContext;
import com.walk_nie.bizgen.agent.pipeline.PromptRenderer;
import com.walk_nie.bizgen.agent.pipeline.Stage;

/** STEP5: 新しい prompt をモデルへ渡し、SQL 文だけを受け取る（LLM）。 */
public final class GenerateSqlMdStage implements Stage<SqlMdState, SqlMdState> {

    @Override
    public String id() {
        return "sqlmd-05-generate-sql";
    }

    @Override
    public boolean llmBacked() {
        return true;
    }

    @Override
    public SqlMdState execute(SqlMdState state, PipelineContext context) {
        state.assertPhase(SqlMdState.Phase.PROMPT_READY);
        LlmRequest request = PromptRenderer.request(context.config(), state.renderedPrompt());
        LlmResponse response = context.ask(request);
        state.setSql(SqlShapeGate.validate(response.content(), state.type(), state.dictionary()));
        state.advance(SqlMdState.Phase.GENERATED);
        return state;
    }
}
