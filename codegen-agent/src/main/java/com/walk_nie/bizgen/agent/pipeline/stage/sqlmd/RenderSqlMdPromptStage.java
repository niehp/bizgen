package com.walk_nie.bizgen.agent.pipeline.stage.sqlmd;

import com.walk_nie.bizgen.agent.generator.sql.TableSchema;
import com.walk_nie.bizgen.agent.generator.sqlmd.SqlMdState;
import com.walk_nie.bizgen.agent.generator.sqlmd.SqlShapeVariables;
import com.walk_nie.bizgen.agent.pipeline.PipelineContext;
import com.walk_nie.bizgen.agent.pipeline.PromptRenderer;
import com.walk_nie.bizgen.agent.pipeline.Stage;
import com.walk_nie.bizgen.agent.util.StrUtil;
import com.walk_nie.bizgen.agent.variable.VariableTable;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** STEP4: 雛形へ列型を適用し、使用表だけの表構造と一緒に prompt テンプレートへ当てる（CODE）。 */
public final class RenderSqlMdPromptStage implements Stage<SqlMdState, SqlMdState> {

    private static final String DEFAULT_PROMPT = "sql-shape-generate";

    @Override
    public String id() {
        return "sqlmd-04-render-prompt";
    }

    @Override
    public boolean llmBacked() {
        return false;
    }

    @Override
    public SqlMdState execute(SqlMdState state, PipelineContext context) {
        state.assertPhase(SqlMdState.Phase.SCHEMAS_LOADED);
        String normalized = SqlShapeVariables.normalize(
                state.rawShape(), state.dictionary(), context.variables());
        state.setNormalizedShape(normalized);

        Map<String, String> values = new LinkedHashMap<String, String>();
        values.put("sqlType", state.type().name());
        values.put("description", state.dictionary().resolveText(state.description()));
        values.put("tableContext", state.dictionary().contextText());
        values.put("fieldsContext", state.dictionary().fieldContext(fieldsInLoadedTables(state)));
        values.put("sqlVariables", state.dictionary().variableText());
        values.put("sqlShape", normalized);
        values.put("maxTables", String.valueOf(context.config().maxTables()));

        String promptName = StrUtil.isBlank(state.request().promptName())
                ? DEFAULT_PROMPT : state.request().promptName();
        try {
            state.setRenderedPrompt(PromptRenderer.render(context.repository(), promptName, values));
        } catch (IOException e) {
            throw new IllegalStateException("SQL prompt の読み込みに失敗: " + promptName, e);
        }
        state.advance(SqlMdState.Phase.PROMPT_READY);
        return state;
    }

    /** 読み込んでいない表のフィールドは prompt へ渡さない（モデルに未知の表を見せない）。 */
    private List<String> fieldsInLoadedTables(SqlMdState state) {
        List<String> result = new ArrayList<String>();
        for (String raw : state.spec().fields()) {
            String token = raw.trim().replace("`", "");
            int dot = token.lastIndexOf('.');
            String prefix = dot <= 0 ? "" : token.substring(0, dot).trim();
            if (!prefix.isEmpty() && !tableLoaded(prefix, state)) {
                continue;
            }
            result.add(token);
        }
        return result;
    }

    private boolean tableLoaded(String prefix, SqlMdState state) {
        String key = VariableTable.normalize(prefix);
        for (TableSchema schema : state.dictionary().tables()) {
            if (key.equals(VariableTable.normalize(schema.japaneseName()))
                    || key.equals(VariableTable.normalize(schema.physicalName()))) {
                return true;
            }
        }
        return false;
    }
}
