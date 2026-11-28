package com.walk_nie.bizgen.agent.md;

import com.walk_nie.bizgen.agent.config.AgentConfig;
import com.walk_nie.bizgen.agent.util.FileUtil;
import com.walk_nie.bizgen.agent.util.StrUtil;

import java.nio.file.Path;
import java.nio.file.Paths;

/**
 * 機能 md の outputDir / outputFile から生成物の保存先を決定する（すべてコード側）。
 *
 * - 出力ルートは設定ファイル（path.generatedJavaRoot / path.outputRoot + sql/）が唯一の基準。
 * - 機能 md で指定できるのはルートからの相対パスだけ。絶対パスと ".." の脱出は拒否する。
 * - outputFile を省略した場合は Java は「パッケージ/クラス名」、SQL は種別名から決める。
 */
public final class OutputPathResolver {

    private OutputPathResolver() {
    }

    /** Java ファイルの保存先。defaultRoot は generatedJavaRoot または featureOutputRoot。 */
    public static Path resolveJava(AgentConfig config, FeatureSpec spec, String packageName,
                                   String className, Path defaultRoot) {
        Path root = defaultRoot.toAbsolutePath().normalize();
        String dir = spec == null ? "" : spec.outputDir("java");
        String file = spec == null ? "" : spec.outputFile("java");
        if (!StrUtil.isBlank(dir)) {
            root = root.resolve(relative(dir, "outputDir")).normalize();
        }
        Path target;
        if (!StrUtil.isBlank(file)) {
            String name = relative(file, "outputFile");
            target = root.resolve(name);
        } else {
            String pkg = StrUtil.isBlank(packageName) ? "" : packageName;
            String cls = StrUtil.isBlank(className) ? "Generated" : className;
            target = root.resolve(FileUtil.packageToPath(pkg, cls));
        }
        target = target.toAbsolutePath().normalize();
        if (!target.toString().endsWith(".java")) {
            target = Paths.get(target + ".java").normalize();
        }
        if (!target.startsWith(defaultRoot.toAbsolutePath().normalize())) {
            throw new IllegalArgumentException("出力先が設定ルートの外です: " + target);
        }
        return target;
    }

    /** SQL の保存先。CLI の --out が最優先、次に機能 md、最後に既定名。 */
    public static String resolveSql(AgentConfig config, FeatureSpec spec, String cliOutput,
                                    String sqlType) {
        if (!StrUtil.isBlank(cliOutput)) {
            return cliOutput;
        }
        String dir = spec == null ? "" : spec.outputDir("sql");
        String file = spec == null ? "" : spec.outputFile("sql");
        if (StrUtil.isBlank(dir) && StrUtil.isBlank(file)) {
            return "";
        }
        Path root = config.outputRoot().toAbsolutePath().normalize().resolve("sql");
        if (!StrUtil.isBlank(dir)) {
            root = root.resolve(relative(dir, "outputDir")).normalize();
        }
        Path target;
        if (!StrUtil.isBlank(file)) {
            target = root.resolve(relative(file, "outputFile"));
        } else {
            target = root.resolve(sqlType.toLowerCase(java.util.Locale.ROOT) + ".sql");
        }
        target = target.toAbsolutePath().normalize();
        if (!target.toString().endsWith(".sql")) {
            target = Paths.get(target + ".sql").normalize();
        }
        Path sqlRoot = config.outputRoot().toAbsolutePath().normalize().resolve("sql");
        if (!target.startsWith(sqlRoot)) {
            throw new IllegalArgumentException("SQL の出力先が設定ルートの外です: " + target);
        }
        return target.toString();
    }

    /** 相対パスだけを許可し、絶対パス・".." ・ルート脱出を確実に拒否する。 */
    private static String relative(String raw, String label) {
        String value = raw.trim().replace('\\', '/');
        if (value.isEmpty() || Paths.get(value).isAbsolute() || value.startsWith("/")) {
            throw new IllegalArgumentException(label + " は設定ルートからの相対パスで指定してください: " + raw);
        }
        for (String segment : value.split("/")) {
            if ("..".equals(segment)) {
                throw new IllegalArgumentException(label + " に " + segment + " は使用できません: " + raw);
            }
        }
        Path normalized = Paths.get(value).normalize();
        if (normalized.getNameCount() == 0) {
            throw new IllegalArgumentException(label + " が不正です: " + raw);
        }
        return normalized.toString().replace('\\', '/');
    }
}
