package com.walk_nie.bizgen.agent.generator.sqlmd;

/** 6 ステップ SQL 生成の入力。機能 md の指定が唯一の真源。 */
public final class SqlMdRequest {

    private final String featureName;
    private final String cliOutput;
    private final String promptName;

    public SqlMdRequest(String featureName, String cliOutput, String promptName) {
        if (featureName == null || featureName.trim().isEmpty()) {
            throw new IllegalArgumentException("--feature が必要です");
        }
        this.featureName = featureName.trim();
        this.cliOutput = cliOutput == null ? "" : cliOutput.trim();
        this.promptName = promptName == null ? "" : promptName.trim();
    }

    public String featureName() {
        return featureName;
    }

    /** CLI --out。機能 md の保存先より優先される。 */
    public String cliOutput() {
        return cliOutput;
    }

    /** prompt md 名の overrides。空なら種別共通の SQL prompt を使う。 */
    public String promptName() {
        return promptName;
    }
}
