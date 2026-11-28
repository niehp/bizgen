package com.walk_nie.bizgen.agent.md;

import com.walk_nie.bizgen.agent.config.AgentConfig;
import com.walk_nie.bizgen.agent.util.FileUtil;
import com.walk_nie.bizgen.agent.util.KeywordExtractor;

import java.io.IOException;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * md リポジトリ。5 段階の設計ドキュメント、prompt、template、表構造を一元管理する。
 * 読み込むファイルは機能 md の参照から決定し、LLM へ渡す情報を必要最小限に抑える。
 */
public final class MdRepository {

    private final AgentConfig config;
    private final Path root;
    private final Path featureRoot;
    private final Map<String, String> baseVariables;
    private final Map<String, String> overrides = new LinkedHashMap<String, String>();

    public MdRepository(AgentConfig config) {
        this.config = config;
        this.root = config.mdRoot().toAbsolutePath().normalize();
        this.featureRoot = config.featureRoot().toAbsolutePath().normalize();
        try {
            this.baseVariables = BaseVariables.load(config);
        } catch (IOException e) {
            throw new MdException("ベース変数の読み込みに失敗: " + config.baseVariableFile(), e);
        }
    }

    public Path root() {
        return root;
    }

    /** 機能描写 md のルート（path.specRoot/feature）。設計 md の 5 段階には含めない。 */
    public Path featureRoot() {
        return featureRoot;
    }

    /** spec/baseVariable.md で定義されたベース変数（機能 md の初期値）。 */
    public Map<String, String> baseVariables() {
        return baseVariables;
    }

    /** CLI --var で渡された上書き値（機能 md より優先）。 */
    public void setOverrides(Map<String, String> values) {
        overrides.clear();
        if (values != null) {
            overrides.putAll(values);
        }
    }

    public Map<String, String> overrides() {
        return Collections.unmodifiableMap(overrides);
    }

    public Path levelDir(DesignLevel level) {
        return level.resolve(root);
    }

    public Path promptDir() {
        return root.resolve("prompt");
    }

    public Path templateDir() {
        return root.resolve("template");
    }

    /** 表構造 md のルート（path.specRoot/schema から導出）。 */
    public Path schemaDir() {
        return config.schemaRoot().toAbsolutePath().normalize();
    }

    /** 機能 md を読み込む（spec/feature が主、旧 spec/usecase・md/03-usecase は後方互換）。 */
    public FeatureSpec loadFeature(String name) throws IOException {
        return loadFeature(name, null);
    }

    /**
     * 機能 md を読み込む。変数の優先順位は「md 側定義 ＞ 引数 ＞ spec/baseVariable.md」。
     * 機能描写 md は spec に属し、設計 md の 5 段階には含めない。
     */
    public FeatureSpec loadFeature(String name, Map<String, String> overrides) throws IOException {
        Path path = resolveFeature(name);
        return new FeatureSpec(MdDoc.parse(path, DesignLevel.USECASE),
                this.baseVariables, mergeOverrides(overrides));
    }

    private Map<String, String> mergeOverrides(Map<String, String> explicit) {
        Map<String, String> merged = new LinkedHashMap<String, String>(this.overrides);
        if (explicit != null) {
            merged.putAll(explicit);
        }
        return merged;
    }

    /** 機能 md の一覧（ベース変数はまだ展開しない）。 */
    public List<MdDoc> listFeatures() throws IOException {
        List<MdDoc> result = new ArrayList<MdDoc>();
        if (FileUtil.exists(featureRoot)) {
            for (Path path : FileUtil.listMarkdown(featureRoot)) {
                result.add(MdDoc.parse(path, DesignLevel.USECASE));
            }
        }
        return result;
    }

    /**
     * 機能 md を解決する。以下の指定形式を受け付ける（上から順に試す）。
     * <ol>
     * <li>md 名だけ（例: {@code sample-order-query-service}）→ spec/feature を主に、旧 spec/usecase・md/03-usecase も互換</li>
     * <li>spec/feature からの相対パス（例: {@code feature/foo.md}）</li>
     * <li>起動ディレクトリからの相対パス（例: {@code spec/feature/foo.md}、{@code md/03-usecase/foo.md}）</li>
     * <li>絶対パス（ただし許可ルート配下のみ）</li>
     * </ol>
     * 許可ルート外への {@code ..} 脱出は拒否する。
     */
    private Path resolveFeature(String name) throws IOException {
        String cleaned = name == null ? "" : name.trim().replace('\\', '/');
        if (cleaned.isEmpty()) {
            throw new MdException("機能 md が指定されていません（例: --feature sample-order-query-service）");
        }
        if (!cleaned.toLowerCase(Locale.ROOT).endsWith(".md")) {
            cleaned = cleaned + ".md";
        }
        Path oldFeatureRoot = featureRoot.getParent().resolve("usecase");
        Path legacyRoot = levelDir(DesignLevel.USECASE);
        Path specRoot = featureRoot.getParent();
        Path cwd = Paths.get("").toAbsolutePath().normalize();
        Path[] roots = {featureRoot, oldFeatureRoot, legacyRoot, specRoot, cwd};
        for (Path root : roots) {
            if (root == null) {
                continue;
            }
            Path raw = Paths.get(cleaned);
            Path candidate = (raw.isAbsolute() ? raw : root.resolve(raw))
                    .toAbsolutePath().normalize();
            if (FileUtil.exists(candidate) && candidate.startsWith(root)) {
                return candidate;
            }
        }
        Path primary = featureRoot.resolve(cleaned).toAbsolutePath().normalize();
        Path legacy = oldFeatureRoot.resolve(cleaned).toAbsolutePath().normalize();
        throw new MdException("機能 md が見つかりません: " + cleaned
                + "\n候補1(新): " + primary
                + "\n候補2(旧): " + legacy
                + "\n--feature には md 名、spec/feature 配下の相対パス、または絶対パスを指定してください。");
    }

    /** 任意レベルの設計 md を読み込む。 */
    public MdDoc load(DesignLevel level, String name) throws IOException {
        return MdDoc.parse(resolve(levelDir(level), name), level);
    }

    /** レベル内の md 一覧を返す。 */
    public List<MdDoc> list(DesignLevel level) throws IOException {
        List<MdDoc> result = new ArrayList<MdDoc>();
        for (Path path : FileUtil.listMarkdown(levelDir(level))) {
            result.add(MdDoc.parse(path, level));
        }
        return result;
    }

    /**
     * 機能 md が参照する設計ドキュメントを読み込む。
     *
     * 読み込み順は決定的:
     * 1. 機能 md の designs: / designRefs: による明示参照（全レベル対象）
     * 2. 機能 md 本文とのキーワード一致による自動追加（gen.maxAutoDesigns 件まで）
     *
     * Java共通・プロジェクト共通も全量読み込みはしない。無関係な設計文で 14B の
     * コンテキストを浪費しないため、必要なものだけを関連度順に取る。
     */
    public List<MdDoc> loadDesigns(FeatureSpec spec) throws IOException {
        if (spec == null) {
            return loadDesigns(Collections.<DesignRef>emptyList(), "", null);
        }
        return loadDesigns(spec.designRefs(), spec.body(), spec.doc().path());
    }

    /** 後方互換: 明示参照のみを読み込む（本文一致による自動追加なし）。 */
    public List<MdDoc> loadDesigns(List<DesignRef> refs) throws IOException {
        return loadDesigns(refs, "", null);
    }

    private List<MdDoc> loadDesigns(List<DesignRef> refs, String featureBody,
                                    Path featurePath) throws IOException {
        Set<String> loaded = new LinkedHashSet<String>();
        List<MdDoc> result = new ArrayList<MdDoc>();

        for (DesignRef ref : refs) {
            if (ref.level() != null) {
                MdDoc doc = load(ref.level(), ref.name());
                if (loaded.add(doc.path().toString())) {
                    result.add(doc);
                }
            } else {
                for (MdDoc doc : findByName(ref.name())) {
                    if (loaded.add(doc.path().toString())) {
                        result.add(doc);
                    }
                }
            }
        }

        int limit = config.maxAutoDesigns();
        if (limit > 0 && featureBody != null && !featureBody.trim().isEmpty()) {
            List<String> keywords = KeywordExtractor.extract(featureBody, 40);
            Path feature = featurePath == null ? null : featurePath.toAbsolutePath().normalize();
            List<ScoredDoc> scored = new ArrayList<ScoredDoc>();
            for (DesignLevel level : DesignLevel.values()) {
                for (MdDoc doc : list(level)) {
                    Path path = doc.path().toAbsolutePath().normalize();
                    if (feature != null && path.equals(feature)) {
                        continue; // 機能 md 自身は設計資料ではない
                    }
                    int score = scoreDesign(doc, keywords);
                    if (score > 0) {
                        scored.add(new ScoredDoc(score, level.ordinal(), path.toString(), doc));
                    }
                }
            }
            Collections.sort(scored, new Comparator<ScoredDoc>() {
                @Override
                public int compare(ScoredDoc left, ScoredDoc right) {
                    if (left.score != right.score) {
                        return right.score - left.score;
                    }
                    if (left.levelOrder != right.levelOrder) {
                        return left.levelOrder - right.levelOrder;
                    }
                    return left.path.compareTo(right.path);
                }
            });
            int added = 0;
            for (ScoredDoc item : scored) {
                if (added >= limit) {
                    break;
                }
                if (loaded.add(item.doc.path().toString())) {
                    result.add(item.doc);
                    added++;
                }
            }
        }
        return result;
    }

    private static int scoreDesign(MdDoc doc, List<String> keywords) {
        String head = (doc.title() + " " + doc.name()).toLowerCase(Locale.ROOT);
        String body = doc.body().toLowerCase(Locale.ROOT);
        int score = 0;
        for (String keyword : keywords) {
            if (head.contains(keyword)) {
                score += 4;
                continue;
            }
            score += Math.min(countOccurrences(body, keyword), 3);
        }
        return score;
    }

    private static int countOccurrences(String haystack, String needle) {
        if (needle.isEmpty()) {
            return 0;
        }
        int count = 0;
        int from = 0;
        while (true) {
            int found = haystack.indexOf(needle, from);
            if (found < 0) {
                return count;
            }
            count++;
            from = found + needle.length();
        }
    }

    private List<MdDoc> findByName(String name) throws IOException {
        List<MdDoc> matches = new ArrayList<MdDoc>();
        for (DesignLevel level : DesignLevel.values()) {
            for (MdDoc doc : list(level)) {
                if (doc.name().equalsIgnoreCase(name)) {
                    matches.add(doc);
                }
            }
        }
        return matches;
    }

    private static final class ScoredDoc {
        private final int score;
        private final int levelOrder;
        private final String path;
        private final MdDoc doc;

        ScoredDoc(int score, int levelOrder, String path, MdDoc doc) {
            this.score = score;
            this.levelOrder = levelOrder;
            this.path = path;
            this.doc = doc;
        }
    }

    /** prompt テンプレートの本文を返す。 */
    public String prompt(String name) throws IOException {
        return readNamed(promptDir(), name);
    }

    /** 機能 md / 表構造などのテンプレート本文を返す。 */
    public String template(String name) throws IOException {
        return readNamed(templateDir(), name);
    }

    /**
     * 表構造 md の本文を返す。
     * 子ディレクトリも再帰的に探し、表名（例: 受注）または相対パス
     * （例: order/受注、order/受注.md）で指定できる。
     * 同名の表名が複数ある場合はどれを読むか決められないため拒否する。
     */
    public String schema(String name) throws IOException {
        String cleaned = name == null ? "" : name.trim().replace('\\', '/');
        if (cleaned.toLowerCase(Locale.ROOT).endsWith(".md")) {
            cleaned = cleaned.substring(0, cleaned.length() - 3);
        }
        if (cleaned.isEmpty()) {
            throw new MdException("表構造 md の表名が指定されていません");
        }
        Path root = schemaDir();
        List<Path> matches = new ArrayList<Path>();
        for (Path path : schemaPaths()) {
            String relative = root.relativize(path.toAbsolutePath().normalize())
                    .toString().replace('\\', '/');
            String relativeName = relative.substring(0, relative.length() - 3);
            String base = FileUtil.baseName(path);
            if (relativeName.equalsIgnoreCase(cleaned)
                    || (!cleaned.contains("/") && base.equalsIgnoreCase(cleaned))) {
                matches.add(path);
            }
        }
        if (matches.isEmpty()) {
            throw new MdException("表構造 md が見つかりません: " + cleaned
                    + "\n利用可能: " + schemaNames());
        }
        if (matches.size() > 1) {
            List<String> paths = new ArrayList<String>();
            for (Path path : matches) {
                paths.add(path.toAbsolutePath().normalize().toString());
            }
            throw new MdException("表構造 md の表名が複数定義されています: " + cleaned
                    + " → " + paths + "\n相対パス（例: order/受注）で指定してください。");
        }
        return FileUtil.read(matches.get(0));
    }

    /** 表構造 md の名前一覧（_ で始まるテンプレートは除外、子ディレクトリを含む）。 */
    public List<String> schemaNames() throws IOException {
        Map<String, String> seen = new LinkedHashMap<String, String>();
        List<String> names = new ArrayList<String>();
        for (Path path : schemaPaths()) {
            String base = FileUtil.baseName(path);
            String previous = seen.put(base.toLowerCase(Locale.ROOT), path.toString());
            if (previous != null) {
                throw new MdException("同じ表名の表構造 md が複数あります: " + base
                        + "\n" + previous + "\n" + path);
            }
            names.add(base);
        }
        Collections.sort(names);
        return names;
    }

    private List<Path> schemaPaths() throws IOException {
        List<Path> result = new ArrayList<Path>();
        for (Path path : FileUtil.listMarkdownRecursive(schemaDir())) {
            if (!FileUtil.baseName(path).startsWith("_")) {
                result.add(path);
            }
        }
        return result;
    }

    private String readNamed(Path directory, String name) throws IOException {
        Path path = resolve(directory, name);
        return FileUtil.read(path);
    }

    private Path resolve(Path directory, String name) throws IOException {
        String cleaned = name == null ? "" : name.trim().replace('\\', '/');
        int slash = cleaned.lastIndexOf('/');
        if (slash >= 0) {
            cleaned = cleaned.substring(slash + 1);
        }
        if (!cleaned.toLowerCase().endsWith(".md")) {
            cleaned = cleaned + ".md";
        }
        Path path = directory.resolve(cleaned).toAbsolutePath().normalize();
        if (!FileUtil.exists(path)) {
            List<String> available = new ArrayList<String>();
            for (Path candidate : FileUtil.listMarkdown(directory)) {
                available.add(FileUtil.baseName(candidate));
            }
            throw new MdException("md ファイルが見つかりません: " + path
                    + "\n利用可能: " + available);
        }
        return path;
    }

    public AgentConfig config() {
        return config;
    }

    /** md リポジトリに伴う失敗。 */
    public static final class MdException extends RuntimeException {
        public MdException(String message) {
            super(message);
        }

        public MdException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
