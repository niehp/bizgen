package com.walk_nie.bizgen.agent.md;

import com.walk_nie.bizgen.agent.config.AgentConfig;
import com.walk_nie.bizgen.agent.util.FileUtil;

import java.io.IOException;
import java.nio.file.Path;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * spec/baseVariable.md に定義されたベース変数を読み込む。
 *
 * 決定論的なルール:
 * - ファイルが無い場合は空の表を返す（ベース変数は任意）。
 * - front matter の key: value だけを変数として扱い、定義順に多ラウンド解決する。
 * - 予約キー（outputDir など）は変数表へ入れず、未解決プレースホルダが残れば即エラー。
 * - 機能 md 側の定義がベース変数より優先される（md を信頼する）。
 */
public final class BaseVariables {

    private BaseVariables() {
    }

    /** 設定ファイルで指定されたベース変数ファイルを読み込む。 */
    public static Map<String, String> load(AgentConfig config) throws IOException {
        if (config == null) {
            return Collections.emptyMap();
        }
        return load(config.baseVariableFile());
    }

    /** 指定ファイルを読み込む。存在しない場合は空の表。 */
    public static Map<String, String> load(Path path) throws IOException {
        Map<String, String> result = new LinkedHashMap<String, String>();
        if (path == null || !FileUtil.exists(path)) {
            return result;
        }
        MdDoc doc = MdDoc.parse(path, null);
        FrontMatterResolver.Resolution resolution = FrontMatterResolver.resolve(
                doc.frontMatter(), null);
        if (!resolution.unresolved().isEmpty()) {
            throw new MdRepository.MdException("ベース変数に未定義のプレースホルダがあります: "
                    + path + " " + resolution.unresolved());
        }
        for (Map.Entry<String, Object> entry : resolution.values().entrySet()) {
            if (!FrontMatterResolver.isReserved(entry.getKey())) {
                result.put(entry.getKey(), String.valueOf(entry.getValue()));
            }
        }
        return Collections.unmodifiableMap(result);
    }
}
