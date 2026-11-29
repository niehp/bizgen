package com.walk_nie.bizgen.agent.generator.sqlmd;

import com.walk_nie.bizgen.agent.generator.sql.TableSchema;
import com.walk_nie.bizgen.agent.json.Json;
import com.walk_nie.bizgen.agent.md.MdRepository;
import com.walk_nie.bizgen.agent.util.StrUtil;
import com.walk_nie.bizgen.agent.variable.VariableTable;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * モデルが返した表名を、spec/schema 配下の表構造だけを根拠に解決する。
 * モデルが勝手に作った表名は採用せず、Catalog に載っている名前だけを通す。
 */
public final class SqlTableNames {

    private SqlTableNames() {
    }

    /** spec/schema を再帰的に読んで作る表名カタログ。 */
    public static final class Catalog {

        private final Map<String, String> alias = new LinkedHashMap<String, String>();
        private final List<String> names = new ArrayList<String>();
        private final List<String> rawAliases = new ArrayList<String>();
        private List<String> sortedAliases;

        public static Catalog load(MdRepository repository) throws IOException {
            Catalog catalog = new Catalog();
            for (String name : repository.schemaNames()) {
                catalog.names.add(name);
                catalog.add(name, name);
                try {
                    TableSchema schema = TableSchema.parse(repository.schema(name), name);
                    catalog.add(schema.japaneseName(), name);
                    catalog.add(schema.physicalName(), name);
                } catch (MdRepository.MdException ignored) {
                    // ファイル名だけでも表名として使えるよう、カタログ登録は継続する。
                }
            }
            return catalog;
        }

        private void add(String token, String name) {
            if (StrUtil.isBlank(token)) {
                return;
            }
            String key = VariableTable.normalize(token);
            if (key.isEmpty()) {
                return;
            }
            if (!rawAliases.contains(token) && alias.get(key) == null) {
                rawAliases.add(token);
            }
            String previous = alias.get(key);
            if (previous != null && !previous.equals(name)) {
                alias.put(key, ""); // 曖昧な別名は解決に使わない
                return;
            }
            if (previous == null) {
                alias.put(key, name);
            }
        }

        public List<String> names() {
            return Collections.unmodifiableList(names);
        }

        /** prompt に渡す「日本語名 / 英語物理名」の一覧。 */
        public String describe() {
            StringBuilder out = new StringBuilder();
            for (String name : names) {
                out.append("- ").append(name).append('\n');
            }
            return out.toString();
        }

        /** 表名トークンを catalog 内の md 名へ解決する。未知なら null。 */
        public String resolve(String token) {
            if (StrUtil.isBlank(token)) {
                return null;
            }
            String key = VariableTable.normalize(token);
            String name = alias.get(key);
            return StrUtil.isBlank(name) ? null : name;
        }

        /** テキストに出てくる既知の表名を初出順に拾う（JSON 以外の応答にも対応）。 */
        public List<String> detect(String text) {
            List<String> result = new ArrayList<String>();
            if (StrUtil.isBlank(text)) {
                return result;
            }
            if (sortedAliases == null) {
                sortedAliases = new ArrayList<String>();
                for (String raw : rawAliases) {
                    String resolved = alias.get(VariableTable.normalize(raw));
                    if (!StrUtil.isBlank(resolved)) {
                        sortedAliases.add(raw);
                    }
                }
                Collections.sort(sortedAliases, new Comparator<String>() {
                    @Override
                    public int compare(String left, String right) {
                        if (left.length() != right.length()) {
                            return right.length() - left.length();
                        }
                        return left.compareTo(right);
                    }
                });
            }
            String source = StrUtil.normalizeNewline(text);
            for (int i = 0; i < source.length();) {
                boolean matched = false;
                for (String key : sortedAliases) {
                    String resolved = alias.get(VariableTable.normalize(key));
                    if (StrUtil.isBlank(resolved) || key.isEmpty()) {
                        continue;
                    }
                    if (!regionMatches(source, i, key)) {
                        continue;
                    }
                    String name = resolved;
                    if (!result.contains(name)) {
                        result.add(name);
                    }
                    i += key.length();
                    matched = true;
                    break;
                }
                if (!matched) {
                    i++;
                }
            }
            return result;
        }

        private static boolean regionMatches(String text, int offset, String key) {
            if (offset + key.length() > text.length()) {
                return false;
            }
            if (offset > 0 && isWordChar(text.charAt(offset - 1))) {
                return false;
            }
            if (!text.regionMatches(true, offset, key, 0, key.length())) {
                return false;
            }
            int end = offset + key.length();
            return end >= text.length() || !isWordChar(text.charAt(end));
        }

        private static boolean isWordChar(char c) {
            // 日本語の助詞（と／の 等）は区切りとして扱い、表名に続く英数字だけを境界とみなす。
            return c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z'
                    || c >= '0' && c <= '9' || c == '_';
        }
    }

    /**
     * LLM 応答から表名を取り出す。JSON 配列 / {"tables":[...]} / 自由文の順に試す。
     * 戻り値はすべて Catalog に存在する md 名。
     */
    public static List<String> parse(String response, Catalog catalog) {
        List<String> result = new ArrayList<String>();
        if (StrUtil.isBlank(response)) {
            return result;
        }
        String json = StrUtil.extractJsonObject(response);
        if (!json.isEmpty()) {
            try {
                Object parsed = Json.parse(json);
                List<Object> values = parsed instanceof List
                        ? Json.asArray(parsed)
                        : Json.asArray(Json.asObject(parsed).get("tables"));
                for (Object value : values) {
                    String name = catalog.resolve(Json.asString(value));
                    if (name != null && !result.contains(name)) {
                        result.add(name);
                    }
                }
            } catch (RuntimeException ignored) {
                // 自由文として拾い直す
            }
        }
        if (result.isEmpty()) {
            for (String name : catalog.detect(response)) {
                if (!result.contains(name)) {
                    result.add(name);
                }
            }
        }
        return result;
    }
}
