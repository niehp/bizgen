package com.walk_nie.bizgen.agent.pipeline.stage.sqlmd;

import com.walk_nie.bizgen.agent.generator.sql.TableSchema;
import com.walk_nie.bizgen.agent.generator.sqlmd.SqlMdState;
import com.walk_nie.bizgen.agent.pipeline.PipelineContext;
import com.walk_nie.bizgen.agent.pipeline.Stage;

import java.io.IOException;

/** STEP3: STEP2 で特定した表だけを spec/schema（再帰）から読む（CODE）。 */
public final class LoadSchemasStage implements Stage<SqlMdState, SqlMdState> {

    @Override
    public String id() {
        return "sqlmd-03-load-schemas";
    }

    @Override
    public boolean llmBacked() {
        return false;
    }

    @Override
    public SqlMdState execute(SqlMdState state, PipelineContext context) {
        state.assertPhase(SqlMdState.Phase.TABLES_DETECTED);
        int max = context.config().maxTables();
        if (state.detectedTables().size() > max) {
            throw new IllegalArgumentException("表数 " + state.detectedTables().size()
                    + " が上限 " + max + " を超えています");
        }
        for (String name : state.detectedTables()) {
            try {
                String markdown = context.repository().schema(name);
                state.dictionary().add(TableSchema.parse(markdown, name));
            } catch (IOException e) {
                throw new IllegalStateException("表構造の読み込みに失敗: " + name, e);
            }
        }
        state.advance(SqlMdState.Phase.SCHEMAS_LOADED);
        return state;
    }
}
