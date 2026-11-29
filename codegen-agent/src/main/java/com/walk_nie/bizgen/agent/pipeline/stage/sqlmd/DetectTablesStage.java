package com.walk_nie.bizgen.agent.pipeline.stage.sqlmd;

import com.walk_nie.bizgen.agent.generator.sqlmd.SqlMdState;
import com.walk_nie.bizgen.agent.generator.sqlmd.SqlTableNames;
import com.walk_nie.bizgen.agent.llm.LlmRequest;
import com.walk_nie.bizgen.agent.llm.LlmResponse;
import com.walk_nie.bizgen.agent.pipeline.PipelineContext;
import com.walk_nie.bizgen.agent.pipeline.PromptRenderer;
import com.walk_nie.bizgen.agent.pipeline.Stage;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * STEP2: SQL 雛形だけをモデルへ渡して使用表を推定する（LLM）。
 * 返された名前は spec/schema のカタログに無ければ採用しない。
 */
public final class DetectTablesStage implements Stage<SqlMdState, SqlMdState> {

    private static final String PROMPT = "sql-table-detect";

    @Override
    public String id() {
        return "sqlmd-02-detect-tables";
    }

    @Override
    public boolean llmBacked() {
        return true;
    }

    @Override
    public SqlMdState execute(SqlMdState state, PipelineContext context) {
        state.assertPhase(SqlMdState.Phase.FEATURE_LOADED);
        try {
            SqlTableNames.Catalog catalog = SqlTableNames.Catalog.load(context.repository());
            Map<String, String> variables = new LinkedHashMap<String, String>();
            variables.put("sqlShape", state.rawShape());
            variables.put("tableCatalog", catalog.describe());
            variables.put("hintTables", state.hintTables().isEmpty()
                    ? "（指定なし。雛形から判断すること）" : state.hintTables().toString());
            LlmRequest request = PromptRenderer.request(context.config(),
                    PromptRenderer.render(context.repository(), PROMPT, variables));
            LlmResponse response = context.ask(request);
            List<String> tables = SqlTableNames.parse(response.content(), catalog);

            boolean fallback = false;
            if (tables.isEmpty()) {
                // モデルが表名を返せない場合でも、既知の表名だけを決定的に拾って続行する。
                // md の tables: 指定がある場合はその順序を優先する。
                java.util.List<String> detected = catalog.detect(
                        state.rawShape() + "\n" + state.description());
                tables = new java.util.ArrayList<String>();
                for (String hint : state.hintTables()) {
                    String name = catalog.resolve(hint);
                    if (name != null && !tables.contains(name)) {
                        tables.add(name);
                    }
                }
                for (String name : detected) {
                    if (!tables.contains(name)) {
                        tables.add(name);
                    }
                }
                fallback = true;
            }
            if (tables.isEmpty()) {
                throw new IllegalArgumentException("SQL 雛形から使用表を特定できませんでした。"
                        + "機能 md の tables: に日本語表名を指定してください。"
                        + "利用可能: " + catalog.names());
            }
            int max = context.config().maxTables();
            if (tables.size() > max) {
                throw new IllegalArgumentException("使用表 " + tables.size() + " 件が上限 "
                        + max + " を超えています。SQL に使う表だけを指定してください");
            }
            state.setDetectedTables(tables, fallback);
            state.advance(SqlMdState.Phase.TABLES_DETECTED);
            return state;
        } catch (IOException e) {
            throw new IllegalStateException("spec/schema の読み込みに失敗: " + e.getMessage(), e);
        }
    }
}
