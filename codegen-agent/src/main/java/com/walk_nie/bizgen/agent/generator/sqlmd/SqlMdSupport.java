package com.walk_nie.bizgen.agent.generator.sqlmd;

import com.walk_nie.bizgen.agent.md.FeatureSpec;
import com.walk_nie.bizgen.agent.util.StrUtil;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** 機能 md から SQL 雛形を決定論的に取り出す。 */
public final class SqlMdSupport {

    private SqlMdSupport() {
    }

    /**
     * SQL 雛形の取得順:
     * 1. front matter の sqlShape / shape（Block scalar の複数行も可）
     * 2. 本文の「SQL 雛形」「期待する SQL の形」セクション（コードフェンス優先）
     */
    public static String shape(FeatureSpec spec) {
        String value = first(spec, "sqlShape", "shape", "sqlshape");
        if (!StrUtil.isBlank(value)) {
            return value.trim();
        }
        String section = section(spec.body(), "SQL 雛形", "期待する SQL の形");
        if (section.isEmpty()) {
            return "";
        }
        String fenced = codeFence(section);
        if (!fenced.isEmpty()) {
            return fenced;
        }
        return sqlLines(section);
    }

    private static String first(FeatureSpec spec, String... keys) {
        for (String key : keys) {
            String value = spec.doc().stringValue(key, "");
            if (!StrUtil.isBlank(value)) {
                return value;
            }
        }
        return "";
    }

    /** 見出しが一致したセクションの本文を返す（次の見出しまで）。 */
    private static String section(String body, String... keywords) {
        if (body == null || body.isEmpty()) {
            return "";
        }
        String[] lines = StrUtil.normalizeNewline(body).split("\n");
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i].trim();
            if (!line.startsWith("#")) {
                continue;
            }
            String heading = line.replaceFirst("^#+", "").trim();
            boolean matched = false;
            for (String keyword : keywords) {
                if (heading.toLowerCase(Locale.ROOT).contains(keyword.toLowerCase(Locale.ROOT))) {
                    matched = true;
                    break;
                }
            }
            if (!matched) {
                continue;
            }
            StringBuilder out = new StringBuilder();
            for (int j = i + 1; j < lines.length; j++) {
                String next = lines[j].trim();
                if (next.startsWith("#")) {
                    break;
                }
                out.append(lines[j]).append('\n');
            }
            return out.toString();
        }
        return "";
    }

    private static String codeFence(String section) {
        String stripped = StrUtil.stripCodeFence(section);
        if (!stripped.equals(section.trim())) {
            return stripped.trim();
        }
        return "";
    }

    /** コードフェンスが無い場合、SQL らしい行だけを採る（説明文は渡さない）。 */
    private static String sqlLines(String section) {
        List<String> result = new ArrayList<String>();
        boolean started = false;
        for (String raw : StrUtil.normalizeNewline(section).split("\n")) {
            String line = raw.trim();
            if (!started) {
                if (isSqlStart(line)) {
                    started = true;
                    result.add(line);
                }
                continue;
            }
            if (line.isEmpty() || line.startsWith("-") || line.startsWith(">")) {
                break;
            }
            result.add(line);
        }
        StringBuilder out = new StringBuilder();
        for (String line : result) {
            out.append(line).append('\n');
        }
        return out.toString().trim();
    }

    private static boolean isSqlStart(String line) {
        String upper = line.toUpperCase(Locale.ROOT);
        return upper.startsWith("SELECT ") || upper.startsWith("UPDATE ")
                || upper.startsWith("DELETE ") || upper.startsWith("WITH ");
    }
}
