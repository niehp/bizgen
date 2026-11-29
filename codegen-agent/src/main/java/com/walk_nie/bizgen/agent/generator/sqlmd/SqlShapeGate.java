package com.walk_nie.bizgen.agent.generator.sqlmd;

import com.walk_nie.bizgen.agent.generator.sql.SqlType;
import com.walk_nie.bizgen.agent.generator.sql.TableDictionary;
import com.walk_nie.bizgen.agent.util.StrUtil;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 生成 SQL の決定論的ゲート。モデル出力をそのまま信じず、構造と変数書式を検査する。 */
public final class SqlShapeGate {

    private static final Pattern TABLE_REF = Pattern.compile(
            "(?i)\\b(?:from|join|update|into)\\s+([A-Za-z_][A-Za-z0-9_]*)");
    private static final Pattern VARIABLE = Pattern.compile(
            "/\\*([A-Za-z][A-Za-z0-9_]*)\\*/([^\\s,;)]+)");
    private static final Pattern VALUE = Pattern.compile(
            "'[^']*'|CURREN_DATE|CURREN_TIMESTAMP|[0-9]+");

    private SqlShapeGate() {
    }

    /** 検査済みの SQL 文（末尾セミコロンは除去）を返す。 */
    public static String validate(String response, SqlType type, TableDictionary dictionary) {
        String sql = StrUtil.stripCodeFence(response).trim();
        if (sql.isEmpty()) {
            throw new IllegalArgumentException("LLM が SQL を返しませんでした");
        }
        if (sql.contains("{{")) {
            throw new IllegalArgumentException("SQL に未解決の {{変数}} が残っています: " + sql);
        }
        if (containsJapanese(sql)) {
            throw new IllegalArgumentException("SQL に日本語名が残っています。英語物理名を使ってください: " + sql);
        }
        int semicolons = count(sql, ';');
        if (semicolons > 1 || semicolons == 1 && !sql.endsWith(";")) {
            throw new IllegalArgumentException("SQL は 1 文のみ・末尾に 1 つのセミコロンだけを許可します: " + sql);
        }
        if (semicolons == 1) {
            sql = sql.substring(0, sql.length() - 1).trim();
        }
        String upper = sql.toUpperCase(Locale.ROOT);
        if (contains(upper, "CREATE ") || contains(upper, " ALTER ")
                || contains(upper, "DROP ") || contains(upper, "TRUNCATE ")) {
            throw new IllegalArgumentException("DDL は生成できません: " + sql);
        }
        String expected = type.name();
        if (!upper.startsWith(expected + " ") && !upper.startsWith(expected + "\n")) {
            // DELETE 種別で削除フラグによる論理削除（UPDATE）になる場合のみ許可する。
            if (!(type == SqlType.DELETE && upper.startsWith("UPDATE "))) {
                throw new IllegalArgumentException("SQL 種別 " + expected + " と先頭キーワードが一致しません: " + sql);
            }
        }
        if (type != SqlType.SELECT && !contains(upper, " WHERE ")) {
            throw new IllegalArgumentException(type.name() + " には WHERE 句が必須です: " + sql);
        }
        Matcher table = TABLE_REF.matcher(sql);
        while (table.find()) {
            String physical = table.group(1);
            boolean known = false;
            for (com.walk_nie.bizgen.agent.generator.sql.TableSchema schema : dictionary.tables()) {
                if (schema.physicalName().equalsIgnoreCase(physical)) {
                    known = true;
                    break;
                }
            }
            if (!known) {
                throw new IllegalArgumentException("読み込んでいない表が SQL にあります: " + physical);
            }
        }
        Matcher variable = VARIABLE.matcher(sql);
        while (variable.find()) {
            String whole = variable.group(0);
            String name = variable.group(1);
            String value = variable.group(2);
            if (!VALUE.matcher(value).matches()) {
                throw new IllegalArgumentException("不正な SQL 変数書式です: " + whole);
            }
            String expectedSpec = SqlShapeVariables.expectedSpec(name, dictionary);
            if (expectedSpec != null && expectedSpec.endsWith(";")) {
                expectedSpec = expectedSpec.substring(0, expectedSpec.length() - 1);
            }
            if (expectedSpec != null && !expectedSpec.equals(whole)) {
                throw new IllegalArgumentException("SQL 変数 " + name + " の型が列定義と一致しません。"
                        + " 期待: " + expectedSpec + " / 実際: " + whole);
            }
        }
        return sql;
    }

    private static boolean containsJapanese(String text) {
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c >= '\u3040' && c <= '\u30ff' || c >= '\u4e00' && c <= '\u9fff') {
                return true;
            }
        }
        return false;
    }

    private static boolean contains(String text, String token) {
        return text.indexOf(token) >= 0;
    }

    private static int count(String text, char target) {
        int count = 0;
        for (int i = 0; i < text.length(); i++) {
            if (text.charAt(i) == target) {
                count++;
            }
        }
        return count;
    }
}
