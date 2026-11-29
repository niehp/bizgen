package com.walk_nie.bizgen.agent.pipeline.stage.sqlmd;

import com.walk_nie.bizgen.agent.generator.sqlmd.SqlMdState;
import com.walk_nie.bizgen.agent.md.OutputPathResolver;
import com.walk_nie.bizgen.agent.pipeline.PipelineContext;
import com.walk_nie.bizgen.agent.pipeline.Stage;
import com.walk_nie.bizgen.agent.util.FileUtil;
import com.walk_nie.bizgen.agent.util.StrUtil;

import java.io.IOException;
import java.nio.file.Path;
import java.nio.file.Paths;

/** STEP6: 機能 md が指定した位置へ SQL を保存する（CODE）。 */
public final class WriteSqlMdStage implements Stage<SqlMdState, SqlMdState> {

    @Override
    public String id() {
        return "sqlmd-06-write-sql";
    }

    @Override
    public boolean llmBacked() {
        return false;
    }

    @Override
    public SqlMdState execute(SqlMdState state, PipelineContext context) {
        state.assertPhase(SqlMdState.Phase.GENERATED);
        String resolved = OutputPathResolver.resolveSql(context.config(), state.spec(),
                state.outputOverride(), state.type().name());
        Path file = StrUtil.isBlank(resolved)
                ? context.config().outputRoot().resolve("sql/" + state.type().name().toLowerCase() + ".sql")
                : Paths.get(resolved);
        file = file.toAbsolutePath().normalize();
        try {
            FileUtil.write(file, state.sql() + "\n");
        } catch (IOException e) {
            throw new IllegalStateException("SQL の書き出しに失敗: " + file, e);
        }
        state.setFile(file);
        state.advance(SqlMdState.Phase.WRITTEN);
        return state;
    }
}
