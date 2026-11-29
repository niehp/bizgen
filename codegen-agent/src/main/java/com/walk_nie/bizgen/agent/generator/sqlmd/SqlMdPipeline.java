package com.walk_nie.bizgen.agent.generator.sqlmd;

import com.walk_nie.bizgen.agent.pipeline.Pipeline;
import com.walk_nie.bizgen.agent.pipeline.PipelineContext;
import com.walk_nie.bizgen.agent.pipeline.stage.sqlmd.DetectTablesStage;
import com.walk_nie.bizgen.agent.pipeline.stage.sqlmd.GenerateSqlMdStage;
import com.walk_nie.bizgen.agent.pipeline.stage.sqlmd.LoadSchemasStage;
import com.walk_nie.bizgen.agent.pipeline.stage.sqlmd.LoadSqlMdStage;
import com.walk_nie.bizgen.agent.pipeline.stage.sqlmd.RenderSqlMdPromptStage;
import com.walk_nie.bizgen.agent.pipeline.stage.sqlmd.WriteSqlMdStage;

import java.util.Arrays;
import java.util.List;

/**
 * 機能 md を入口にした 6 ステップ SQL 生成。
 *
 * STEP1 機能 md 読込 / STEP2 雛形から表を推定(LLM) / STEP3 spec/schema 再帰読込 /
 * STEP4 prompt テンプレート適用 / STEP5 SQL 生成(LLM) / STEP6 md 指定先へ保存。
 * ルーティング・検証・状態遷移はコード、モデルは表名推定と SQL 草稿だけを担当する。
 */
public final class SqlMdPipeline {

    private final Pipeline pipeline;

    public SqlMdPipeline() {
        this.pipeline = new Pipeline("sql-md-gen")
                .add(new LoadSqlMdStage())
                .add(new DetectTablesStage())
                .add(new LoadSchemasStage())
                .add(new RenderSqlMdPromptStage())
                .add(new GenerateSqlMdStage())
                .add(new WriteSqlMdStage());
    }

    public static List<String> stageIds() {
        return Arrays.asList(
                "sqlmd-01-load-feature [CODE]",
                "sqlmd-02-detect-tables [LLM]",
                "sqlmd-03-load-schemas [CODE]",
                "sqlmd-04-render-prompt [CODE]",
                "sqlmd-05-generate-sql [LLM]",
                "sqlmd-06-write-sql [CODE]");
    }

    public SqlMdState run(SqlMdRequest request, PipelineContext context) {
        return pipeline.run(new SqlMdState(request), context);
    }

    public Pipeline pipeline() {
        return pipeline;
    }
}
