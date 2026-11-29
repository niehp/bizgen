package com.walk_nie.bizgen.agent.md;

import com.walk_nie.bizgen.agent.util.FileUtil;
import com.walk_nie.bizgen.agent.util.StrUtil;

import java.io.IOException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 1 つの設計 md ファイル。先頭の --- で囲んだ front matter と本文を持つ。
 * front matter は変数定義・設計ドキュメント参照・生成モードなどのメタ情報を表す。
 *
 * <p>front matter の値は 1 行のほか、以下も使える:</p>
 * <ul>
 *   <li>{@code key: |} / {@code key: >} ではじまるインデントBlock（改行保持 / 折り返し）</li>
 *   <li>{@code key: 1行目} の次のインデント行を続きとして扱う（改行連結）</li>
 * </ul>
 * <p>{@code key:} に続く "- item" は従来どおり List として扱う。</p>
 */
public final class MdDoc {

    private final Path path;
    private final DesignLevel level;
    private final String name;
    private final Map<String, Object> frontMatter;
    private final String body;
    private final String title;

    public MdDoc(Path path, DesignLevel level, Map<String, Object> frontMatter, String body) {
        this.path = path;
        this.level = level;
        this.name = FileUtil.baseName(path);
        this.frontMatter = frontMatter == null
                ? new LinkedHashMap<String, Object>() : frontMatter;
        this.body = StrUtil.normalizeNewline(body == null ? "" : body).trim();
        this.title = extractTitle(this.body);
    }

    /** ファイルを読み込んで MdDoc にする。 */
    public static MdDoc parse(Path path, DesignLevel level) throws IOException {
        String text = FileUtil.read(path);
        return new MdDoc(path, level, parseFrontMatter(text), extractBody(text));
    }

    private static String extractBody(String text) {
        String normalized = StrUtil.normalizeNewline(text);
        if (!normalized.startsWith("---")) {
            return normalized;
        }
        int firstNewline = normalized.indexOf('\n');
        if (firstNewline < 0) {
            return "";
        }
        String afterOpen = normalized.substring(firstNewline + 1);
        int close = afterOpen.indexOf("\n---");
        if (close < 0) {
            return normalized;
        }
        int bodyStart = close + 4;
        if (bodyStart < afterOpen.length() && afterOpen.charAt(bodyStart) == '\n') {
            bodyStart++;
        }
        return afterOpen.substring(bodyStart);
    }

    private static Map<String, Object> parseFrontMatter(String text) {
        Map<String, Object> result = new LinkedHashMap<String, Object>();
        String normalized = StrUtil.normalizeNewline(text);
        if (!normalized.startsWith("---")) {
            return result;
        }
        int firstNewline = normalized.indexOf('\n');
        if (firstNewline < 0) {
            return result;
        }
        String afterOpen = normalized.substring(firstNewline + 1);
        int close = afterOpen.indexOf("\n---");
        if (close < 0) {
            return result;
        }
        String block = afterOpen.substring(0, close);
        String[] lines = block.split("\n", -1);
        String currentKey = null;

        for (int i = 0; i < lines.length; ) {
            String raw = lines[i];
            String line = raw.trim();
            if (line.isEmpty() || line.startsWith("#")) {
                i++;
                continue;
            }
            if (line.startsWith("- ") && currentKey != null) {
                appendListItem(result, currentKey, line.substring(2));
                i++;
                continue;
            }
            int colon = line.indexOf(':');
            if (colon <= 0) {
                currentKey = null;
                i++;
                continue;
            }

            int keyIndent = leadingSpaces(raw);
            currentKey = line.substring(0, colon).trim();
            String value = line.substring(colon + 1).trim();

            if (isBlockIndicator(value)) {
                BlockValue blockValue = readBlock(lines, i + 1, keyIndent, value);
                result.put(currentKey, blockValue.value());
                i = blockValue.nextIndex();
                continue;
            }

            // インデントされた続き行は改行で連結する。リスト項目と nested key はここでは扱わない。
            StringBuilder joined = new StringBuilder(value);
            int next = i + 1;
            int pendingBlank = 0;
            while (next < lines.length) {
                String nextRaw = lines[next];
                String nextLine = nextRaw.trim();
                if (nextLine.isEmpty()) {
                    pendingBlank++;
                    next++;
                    continue;
                }
                if (nextLine.startsWith("#") || nextLine.startsWith("- ")
                        || leadingSpaces(nextRaw) <= keyIndent || nextLine.indexOf(':') > 0) {
                    break;
                }
                for (int blank = 0; blank < pendingBlank; blank++) {
                    joined.append('\n');
                }
                pendingBlank = 0;
                if (joined.length() > 0) {
                    joined.append('\n');
                }
                joined.append(nextLine);
                next++;
            }
            result.put(currentKey, joined.toString());
            i = next;
        }
        return result;
    }

    @SuppressWarnings("unchecked")
    private static void appendListItem(Map<String, Object> result, String key, String item) {
        Object existing = result.get(key);
        List<String> list;
        if (existing instanceof List) {
            list = (List<String>) existing;
        } else {
            list = new ArrayList<String>();
        }
        list.add(StrUtil.trimToEmpty(item));
        result.put(key, list);
    }

    private static int leadingSpaces(String line) {
        int count = 0;
        while (count < line.length() && line.charAt(count) == ' ') {
            count++;
        }
        return count;
    }

    private static boolean isBlockIndicator(String value) {
        if (value.isEmpty() || (value.charAt(0) != '|' && value.charAt(0) != '>')) {
            return false;
        }
        for (int i = 1; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c != '+' && c != '-' && !Character.isDigit(c)) {
                return false;
            }
        }
        return true;
    }

    /** {@code key: |} / {@code key: >} の Block を読み、共通インデントを落として返す。 */
    private static BlockValue readBlock(String[] lines, int start, int keyIndent, String indicator) {
        List<String> collected = new ArrayList<String>();
        int minIndent = Integer.MAX_VALUE;
        int next = start;
        while (next < lines.length) {
            String raw = lines[next];
            if (raw.trim().isEmpty()) {
                collected.add("");
                next++;
                continue;
            }
            int indent = leadingSpaces(raw);
            if (indent <= keyIndent) {
                break;
            }
            collected.add(raw);
            minIndent = Math.min(minIndent, indent);
            next++;
        }
        if (minIndent == Integer.MAX_VALUE) {
            minIndent = keyIndent + 1;
        }

        boolean folded = indicator.charAt(0) == '>';
        boolean keepTrailing = indicator.endsWith("+");
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < collected.size(); i++) {
            String raw = collected.get(i);
            String content = raw.length() >= minIndent ? raw.substring(minIndent) : "";
            if (i > 0) {
                boolean joinBySpace = folded && !content.isEmpty()
                        && !collected.get(i - 1).trim().isEmpty();
                out.append(joinBySpace ? ' ' : '\n');
            }
            out.append(content);
        }
        if (!keepTrailing) {
            while (out.length() > 0 && out.charAt(out.length() - 1) == '\n') {
                out.setLength(out.length() - 1);
            }
        }
        return new BlockValue(out.toString(), next);
    }

    /** Block scalar の解析結果（値と次に読む行番号）。 */
    private static final class BlockValue {
        private final String value;
        private final int nextIndex;

        private BlockValue(String value, int nextIndex) {
            this.value = value;
            this.nextIndex = nextIndex;
        }

        private String value() {
            return value;
        }

        private int nextIndex() {
            return nextIndex;
        }
    }

    private static String extractTitle(String body) {
        for (String line : body.split("\n")) {
            String trimmed = line.trim();
            if (trimmed.startsWith("# ")) {
                return trimmed.substring(2).trim();
            }
        }
        return "";
    }

    public Path path() {
        return path;
    }

    public DesignLevel level() {
        return level;
    }

    public String name() {
        return name;
    }

    public String body() {
        return body;
    }

    public String title() {
        return title;
    }

    public Map<String, Object> frontMatter() {
        return Collections.unmodifiableMap(frontMatter);
    }

    public String stringValue(String key, String defaultValue) {
        Object value = frontMatter.get(key);
        return value == null || StrUtil.isBlank(String.valueOf(value))
                ? defaultValue : String.valueOf(value).trim();
    }

    @SuppressWarnings("unchecked")
    public List<String> listValue(String key) {
        Object value = frontMatter.get(key);
        if (value instanceof List) {
            return new ArrayList<String>((List<String>) value);
        }
        if (value != null && !StrUtil.isBlank(String.valueOf(value))) {
            List<String> single = new ArrayList<String>();
            single.add(String.valueOf(value).trim());
            return single;
        }
        return new ArrayList<String>();
    }

    @SuppressWarnings("unchecked")
    public Map<String, String> mapValue(String key) {
        Map<String, String> result = new LinkedHashMap<String, String>();
        Object value = frontMatter.get(key);
        if (value instanceof Map) {
            for (Map.Entry<String, Object> entry : ((Map<String, Object>) value).entrySet()) {
                result.put(entry.getKey(), String.valueOf(entry.getValue()));
            }
        } else if (value != null) {
            for (String line : String.valueOf(value).split("[\\n;]")) {
                int equal = line.indexOf('=');
                if (equal > 0) {
                    result.put(line.substring(0, equal).trim(), line.substring(equal + 1).trim());
                }
            }
        }
        return result;
    }
}
