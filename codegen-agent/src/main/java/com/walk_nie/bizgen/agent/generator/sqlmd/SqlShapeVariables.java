package com.walk_nie.bizgen.agent.generator.sqlmd;

import com.walk_nie.bizgen.agent.generator.sql.ColumnDef;
import com.walk_nie.bizgen.agent.generator.sql.TableDictionary;
import com.walk_nie.bizgen.agent.generator.sql.TableSchema;
import com.walk_nie.bizgen.agent.util.StrUtil;
import com.walk_nie.bizgen.agent.variable.NamingStyle;
import com.walk_nie.bizgen.agent.variable.VariableTable;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * SQL 雛形の変数を、対応する列の型に応じた SQL 変数書式へ変換する（決定論的）。
 *
 * - {{受注ID}} / {{orderId}} / {{order_id}} → 文字型の SQL 変数マーカー
 * - {{受注日}} → 日付型の SQL 変数マーカー
 * - {{更新日時}} → 日時型の SQL 変数マーカー
 * - 既に SQL 変数マーカーの形なら値だけを列型に合わせて付け替える。
 * - 表名のプレースホルダは英語物理名へ、列と無関係な定義済み変数はその値へ置換する。
 */
public final class SqlShapeVariables {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{([^{}]+)\\}\\}");
    private static final Pattern MARKER = Pattern.compile(
            "/\\*([A-Za-z][A-Za-z0-9_]*)\\*/('[^']*'|CURREN_DATE|CURREN_TIMESTAMP|[0-9]+)");

    private SqlShapeVariables() {
    }

    public static String normalize(String shape, TableDictionary dictionary, VariableTable variables) {
        if (StrUtil.isBlank(shape)) {
            throw new IllegalArgumentException("SQL 雛形が空です。機能 md に sqlShape を記載してください");
        }
        // 日本語の表名・項目名を英語物理名へ（プレースホルダの中も対象）。
        String result = dictionary.resolveText(shape);

        Matcher placeholder = PLACEHOLDER.matcher(result);
        StringBuffer out = new StringBuffer();
        while (placeholder.find()) {
            String replacement = resolvePlaceholder(placeholder.group(1), dictionary, variables);
            placeholder.appendReplacement(out, Matcher.quoteReplacement(replacement));
        }
        placeholder.appendTail(out);
        result = out.toString();

        Matcher marker = MARKER.matcher(result);
        out = new StringBuffer();
        while (marker.find()) {
            ColumnDef column = findColumn(marker.group(1), dictionary, false);
            String replacement = column == null ? marker.group(0) : column.variableSpec();
            marker.appendReplacement(out, Matcher.quoteReplacement(replacement));
        }
        marker.appendTail(out);
        return out.toString();
    }

    private static String resolvePlaceholder(String expression, TableDictionary dictionary,
                                             VariableTable variables) {
        int pipe = expression.indexOf('|');
        String key = (pipe < 0 ? expression : expression.substring(0, pipe)).trim();
        String styleToken = pipe < 0 ? "" : expression.substring(pipe + 1).trim();
        if (key.isEmpty()) {
            throw new IllegalArgumentException("SQL 雛形に空の変数があります: {{" + expression + "}}");
        }
        String table = findTable(key, dictionary);
        if (table != null) {
            return table;
        }
        ColumnDef column = findColumn(key, dictionary, true);
        if (column != null) {
            return column.variableSpec();
        }
        if (variables != null && variables.contains(key)) {
            String value = variables.resolve(key, NamingStyle.fromToken(styleToken));
            return value == null ? "" : value;
        }
        throw new IllegalArgumentException("SQL 雛形の変数 " + key
                + " は表構造にも機能 md の変数にも一致しません（変数は「表.列」または列名で指定）");
    }

    /** 変数名から期待される SQL 変数書式を返す。列と無関係なら null。 */
    public static String expectedSpec(String name, TableDictionary dictionary) {
        ColumnDef column = findColumn(name, dictionary, false);
        return column == null ? null : column.variableSpec();
    }

    private static String findTable(String token, TableDictionary dictionary) {
        String key = VariableTable.normalize(token);
        for (TableSchema schema : dictionary.tables()) {
            if (key.equals(VariableTable.normalize(schema.japaneseName()))
                    || key.equals(VariableTable.normalize(schema.physicalName()))) {
                return schema.physicalName();
            }
        }
        return null;
    }

    /** tableQualified=true のときは未解決を例外にする（列変数として必須）。 */
    private static ColumnDef findColumn(String token, TableDictionary dictionary, boolean strict) {
        String tablePart = null;
        String columnPart = token;
        int dot = token.lastIndexOf('.');
        if (dot > 0) {
            tablePart = token.substring(0, dot).trim();
            columnPart = token.substring(dot + 1).trim();
        }
        String tableName = tablePart == null ? null : findTable(tablePart, dictionary);
        if (tablePart != null && tableName == null) {
            if (strict) {
                throw new IllegalArgumentException("SQL 雛形の変数 " + token
                        + " の表名が読み込まれていません: " + tablePart);
            }
            return null;
        }
        String key = VariableTable.normalize(columnPart);
        List<ColumnDef> found = new ArrayList<ColumnDef>();
        for (TableSchema schema : dictionary.tables()) {
            if (tableName != null && !tableName.equals(schema.physicalName())) {
                continue;
            }
            for (ColumnDef column : schema.columns()) {
                if (matches(column, key)) {
                    found.add(column);
                }
            }
        }
        if (found.isEmpty()) {
            if (strict) {
                throw new IllegalArgumentException("SQL 雛形の変数 " + token
                        + " に対応する列が表構造にありません");
            }
            return null;
        }
        if (found.size() > 1) {
            throw new IllegalArgumentException("SQL 雛形の変数 " + token
                    + " は複数表の列に一致します。「表.列」の形式で指定してください");
        }
        return found.get(0);
    }

    private static boolean matches(ColumnDef column, String normalizedKey) {
        return normalizedKey.equals(VariableTable.normalize(column.japaneseName()))
                || normalizedKey.equals(VariableTable.normalize(column.physicalName()))
                || normalizedKey.equals(VariableTable.normalize(column.variableName()))
                || normalizedKey.equals(VariableTable.normalize(
                        NamingStyle.UPPER_CAMEL.convert(column.physicalName())))
                || normalizedKey.equals(VariableTable.normalize(
                        NamingStyle.LOWER_SNAKE.convert(column.physicalName())));
    }
}
