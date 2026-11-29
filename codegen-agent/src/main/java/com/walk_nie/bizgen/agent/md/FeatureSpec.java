package com.walk_nie.bizgen.agent.md;

import com.walk_nie.bizgen.agent.util.StrUtil;
import com.walk_nie.bizgen.agent.variable.VariableTable;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 機能 md を型付きにしたもの。変数定義・設計参照・生成モード・対象ファイルを保持する。
 */
public final class FeatureSpec {

    private final MdDoc doc;
    private final Map<String, String> variables;
    private final List<String> unresolvedFrontMatter;
    private final List<DesignRef> designRefs;
    private final String mode;
    private final String targetFile;
    private final String targetMethod;
    private final String outputDir;
    private final String outputFile;

    public FeatureSpec(MdDoc doc) {
        this(doc, null, null);
    }

    public FeatureSpec(MdDoc doc, Map<String, String> baseVariables) {
        this(doc, baseVariables, null);
    }

    /** baseVariables を初期値、overrides（CLI --var）を最優先に front matter を多ラウンド解決する。 */
    public FeatureSpec(MdDoc doc, Map<String, String> baseVariables, Map<String, String> overrides) {
        FrontMatterResolver.Resolution resolution = FrontMatterResolver.resolve(
                doc.frontMatter(), baseVariables, overrides);
        this.doc = new MdDoc(doc.path(), doc.level(), resolution.values(), doc.body());
        // 元のキー表記を保ったまま、base < md < CLI の順で変数表を組み立てる。
        Map<String, String> vars = new LinkedHashMap<String, String>();
        if (baseVariables != null) {
            for (Map.Entry<String, String> entry : baseVariables.entrySet()) {
                if (!FrontMatterResolver.isReserved(entry.getKey())) {
                    vars.put(entry.getKey(), entry.getValue());
                }
            }
        }
        for (Map.Entry<String, Object> entry : resolution.values().entrySet()) {
            if (!FrontMatterResolver.isReserved(entry.getKey())) {
                vars.put(entry.getKey(), String.valueOf(entry.getValue()));
            }
        }
        if (overrides != null) {
            for (Map.Entry<String, String> entry : overrides.entrySet()) {
                if (!FrontMatterResolver.isReserved(entry.getKey())) {
                    vars.put(entry.getKey(), entry.getValue());
                }
            }
        }
        this.variables = vars;
        this.unresolvedFrontMatter = resolution.unresolved();
        List<DesignRef> refs = new ArrayList<DesignRef>();
        for (String token : this.doc.listValue("designs")) {
            refs.add(DesignRef.parse(token));
        }
        for (String token : this.doc.listValue("designRefs")) {
            refs.add(DesignRef.parse(token));
        }
        this.designRefs = refs;
        this.mode = this.doc.stringValue("mode", "");
        this.targetFile = this.doc.stringValue("targetFile", "");
        this.targetMethod = this.doc.stringValue("targetMethod", "");
        this.outputDir = firstValue("outputDir", "outputdir", "output_dir");
        this.outputFile = firstValue("outputFile", "outputfile", "output_file");
    }

    public MdDoc doc() {
        return doc;
    }

    public String title() {
        return doc.title().isEmpty() ? doc.name() : doc.title();
    }

    public String body() {
        return doc.body();
    }

    public Map<String, String> variables() {
        return variables;
    }

    /** front matter に残った未定義／循環参照のプレースホルダ式。 */
    public List<String> unresolvedFrontMatter() {
        return unresolvedFrontMatter;
    }

    public List<DesignRef> designRefs() {
        return designRefs;
    }

    /** NEW_FILE / ADD_METHOD / MODIFY_METHOD。空なら LLM に分類させる。 */
    public String mode() {
        return mode;
    }

    public String targetFile() {
        return targetFile;
    }

    public String targetMethod() {
        return targetMethod;
    }

    /** 生成物の保存先ディレクトリ（設定ファイルの出力ルートからの相対パス）。 */
    public String outputDir() {
        return outputDir;
    }

    /** 生成物のファイル名（outputDir からの相対パス。空ならクラス名／種別から決定）。 */
    public String outputFile() {
        return outputFile;
    }

    /** java / sql 別の上書き。無ければ共通の outputDir / outputFile を使う。 */
    public String outputDir(String kind) {
        return firstValue(kind + "OutputDir", kind + "OutputDir".toLowerCase(java.util.Locale.ROOT),
                "outputDir", "outputdir");
    }

    public String outputFile(String kind) {
        return firstValue(kind + "OutputFile", kind + "OutputFile".toLowerCase(java.util.Locale.ROOT),
                "outputFile", "outputfile");
    }

    private String firstValue(String... keys) {
        for (String key : keys) {
            String value = this.doc.stringValue(key, "");
            if (!StrUtil.isBlank(value)) {
                return value.trim();
            }
        }
        return "";
    }

    /** java / sql / both。省略時は java とみなす（总体流程の入口）。 */
    public String generate() {
        return doc.stringValue("generate", "").trim().toLowerCase(java.util.Locale.ROOT);
    }

    /** SQL 種別（select / update / delete）。 */
    public String sqlType() {
        return doc.stringValue("sqltype", "").trim();
    }

    /** 日本語の対象表名（カンマ区切り）。 */
    public String tables() {
        return doc.stringValue("tables", "").trim();
    }

    /** SQL の対象フィールド（日本語名 / 表.フィールド名）。list 形式と CSV の両方を受け付ける。 */
    public List<String> fields() {
        List<String> result = new ArrayList<String>();
        for (String entry : doc.listValue("fields")) {
            result.addAll(StrUtil.splitCsv(entry.replace("`", "")));
        }
        return result;
    }

    /** Java のクラス／メソッド／処理フローを本文から型付きで取り出す（変数展開済み）。 */
    public JavaFeatureOutline javaOutline() {
        VariableTable table = new VariableTable();
        table.putAll(variables);
        return JavaFeatureOutline.parse(table.resolveText(body()));
    }

    /** SQL 生成の説明。無ければ md 本文の先頭 400 文字を使う。 */
    public String sqlDescription() {
        String value = doc.stringValue("desc", doc.stringValue("description", ""));
        if (!value.trim().isEmpty()) {
            return value.trim();
        }
        String body = body().trim();
        return body.length() <= 400 ? body : body.substring(0, 400);
    }

    /** SQL 雛形（省略可）。sqlShape / shape の両方を受け付ける。 */
    public String sqlShape() {
        for (String key : new String[]{"sqlShape", "sqlshape", "shape"}) {
            String value = doc.stringValue(key, "").trim();
            if (!value.isEmpty()) {
                return value;
            }
        }
        return "";
    }
}
