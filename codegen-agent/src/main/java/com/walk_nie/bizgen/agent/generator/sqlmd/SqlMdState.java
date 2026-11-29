package com.walk_nie.bizgen.agent.generator.sqlmd;

import com.walk_nie.bizgen.agent.generator.sql.SqlType;
import com.walk_nie.bizgen.agent.generator.sql.TableDictionary;
import com.walk_nie.bizgen.agent.md.FeatureSpec;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/** 6 ステップ SQL 生成の型付き状態。フェーズ遷移はすべてステージ側のコードが行う。 */
public final class SqlMdState {

    public enum Phase {
        INIT, FEATURE_LOADED, TABLES_DETECTED, SCHEMAS_LOADED, PROMPT_READY, GENERATED, WRITTEN
    }

    private final SqlMdRequest request;
    private Phase phase = Phase.INIT;
    private FeatureSpec spec;
    private SqlType type;
    private String description;
    private String rawShape;
    private String normalizedShape;
    private List<String> hintTables = new ArrayList<String>();
    private List<String> detectedTables = new ArrayList<String>();
    private boolean detectionFallback;
    private TableDictionary dictionary = new TableDictionary();
    private String renderedPrompt;
    private String outputOverride;
    private String sql;
    private Path file;

    public SqlMdState(SqlMdRequest request) {
        this.request = request;
    }

    public SqlMdRequest request() {
        return request;
    }

    public Phase phase() {
        return phase;
    }

    public void assertPhase(Phase expected) {
        if (phase != expected) {
            throw new IllegalStateException("期待フェーズ " + expected + " に対し現在 " + phase);
        }
    }

    public void advance(Phase next) {
        this.phase = next;
    }

    public FeatureSpec spec() {
        return spec;
    }

    public void setSpec(FeatureSpec spec, SqlType type, String description, String rawShape,
                        List<String> hintTables) {
        this.spec = spec;
        this.type = type;
        this.description = description == null ? "" : description;
        this.rawShape = rawShape == null ? "" : rawShape;
        this.hintTables = hintTables == null ? new ArrayList<String>()
                : new ArrayList<String>(hintTables);
    }

    public SqlType type() {
        return type;
    }

    public String description() {
        return description;
    }

    /** 機能 md に書かれた SQL 雛形（変数置換前）。 */
    public String rawShape() {
        return rawShape;
    }

    /** 表構造と列型を適用して正規化した SQL 雛形。 */
    public String normalizedShape() {
        return normalizedShape;
    }

    public void setNormalizedShape(String normalizedShape) {
        this.normalizedShape = normalizedShape;
    }

    public List<String> hintTables() {
        return hintTables;
    }

    public List<String> detectedTables() {
        return detectedTables;
    }

    public void setDetectedTables(List<String> detectedTables, boolean fallback) {
        this.detectedTables = detectedTables == null ? new ArrayList<String>()
                : new ArrayList<String>(detectedTables);
        this.detectionFallback = fallback;
    }

    /** モデルが表名を返せず、コード側のキーワード検出で補った場合 true。 */
    public boolean detectionFallback() {
        return detectionFallback;
    }

    public TableDictionary dictionary() {
        return dictionary;
    }

    public String renderedPrompt() {
        return renderedPrompt;
    }

    public void setRenderedPrompt(String renderedPrompt) {
        this.renderedPrompt = renderedPrompt;
    }

    /** CLI --out または機能 md の out: で指定された保存先（他より優先）。 */
    public String outputOverride() {
        return outputOverride;
    }

    public void setOutputOverride(String outputOverride) {
        this.outputOverride = outputOverride == null ? "" : outputOverride.trim();
    }

    public String sql() {
        return sql;
    }

    public void setSql(String sql) {
        this.sql = sql;
    }

    public Path file() {
        return file;
    }

    public void setFile(Path file) {
        this.file = file;
    }
}
