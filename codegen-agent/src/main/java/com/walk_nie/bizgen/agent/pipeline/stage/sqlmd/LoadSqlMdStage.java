package com.walk_nie.bizgen.agent.pipeline.stage.sqlmd;

import com.walk_nie.bizgen.agent.generator.sql.SqlType;
import com.walk_nie.bizgen.agent.generator.sqlmd.SqlMdState;
import com.walk_nie.bizgen.agent.generator.sqlmd.SqlMdSupport;
import com.walk_nie.bizgen.agent.md.FeatureSpec;
import com.walk_nie.bizgen.agent.pipeline.PipelineContext;
import com.walk_nie.bizgen.agent.pipeline.Stage;
import com.walk_nie.bizgen.agent.util.StrUtil;

import java.io.IOException;
import java.util.List;

/** STEP1: 機能描写 md を読み、種別・雛形・保存先を確定する（CODE）。 */
public final class LoadSqlMdStage implements Stage<SqlMdState, SqlMdState> {

    @Override
    public String id() {
        return "sqlmd-01-load-feature";
    }

    @Override
    public boolean llmBacked() {
        return false;
    }

    @Override
    public SqlMdState execute(SqlMdState state, PipelineContext context) {
        state.assertPhase(SqlMdState.Phase.INIT);
        try {
            FeatureSpec spec = context.repository().loadFeature(state.request().featureName());
            SqlType type = SqlType.fromToken(sqlType(spec));
            if (type == null) {
                throw new IllegalArgumentException("機能 md に sqltype: select|update|delete が必要です: "
                        + spec.doc().path());
            }
            String shape = SqlMdSupport.shape(spec);
            if (StrUtil.isBlank(shape)) {
                throw new IllegalArgumentException("機能 md に SQL 雛形がありません（sqlShape または"
                        + "「## 期待する SQL の形」セクション）: " + spec.doc().path());
            }
            List<String> hints = StrUtil.splitCsv(spec.tables());
            state.setSpec(spec, type, spec.sqlDescription(), shape, hints);
            String output = state.request().cliOutput();
            if (StrUtil.isBlank(output)) {
                output = spec.doc().stringValue("out", "");
            }
            state.setOutputOverride(output);
            state.advance(SqlMdState.Phase.FEATURE_LOADED);
            return state;
        } catch (IOException e) {
            throw new IllegalStateException("機能 md の読み込みに失敗: "
                    + state.request().featureName(), e);
        }
    }

    private String sqlType(FeatureSpec spec) {
        for (String key : new String[]{"sqltype", "sqlType", "sql_kind", "type"}) {
            String value = spec.doc().stringValue(key, "");
            if (!StrUtil.isBlank(value)) {
                return value;
            }
        }
        return "";
    }
}
