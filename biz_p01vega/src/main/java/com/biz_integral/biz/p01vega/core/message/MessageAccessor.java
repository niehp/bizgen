/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.core.message;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.text.MessageFormat;
import java.util.Properties;

/**
 * メッセージ-accessor（MessageAccessor 相当）。
 *
 * <p>メッセージリソースのパスは dicon の {@code <property name="resource">} で
 * 注入される。{@code {0}} 形式のプレースホルダを MessageFormat で置換する。</p>
 *
 * @author HAIPING NIE
 */
public final class MessageAccessor {

    private final Properties messages = new Properties();
    private String resource;

    /**
     * 空の {@link MessageAccessor} を生成する。
     * リソースは {@link #setResource(String)} と {@link #initialize()} で設定する。
     */
    public MessageAccessor() {
    }

    /**
     * メッセージリソースのパスを設定する（dicon から注入）。
     *
     * @param resource クラスパス上のリソース名、またはファイルパス
     */
    public void setResource(String resource) {
        this.resource = resource;
    }

    /**
     * メッセージリソースを読み込む（S2Container の {@code initMethod} から呼ばれる）。
     *
     * @throws IllegalStateException リソース未設定または読込失敗の場合
     * @throws IllegalArgumentException リソースが見つからない場合
     */
    public void initialize() {
        if (resource == null || resource.trim().isEmpty()) {
            throw new IllegalStateException("message resource が設定されていません");
        }
        InputStream in = null;
        try {
            Path path = Paths.get(resource);
            if (Files.isRegularFile(path)) {
                in = Files.newInputStream(path);
            } else {
                in = Thread.currentThread().getContextClassLoader()
                        .getResourceAsStream(resource);
            }
            if (in == null) {
                throw new IllegalArgumentException(
                        "メッセージリソースが見つかりません: " + resource);
            }
            messages.clear();
            messages.load(new java.io.InputStreamReader(in, "UTF-8"));
        } catch (IOException e) {
            throw new IllegalStateException("メッセージリソースの読込に失敗しました", e);
        } finally {
            if (in != null) {
                try {
                    in.close();
                } catch (IOException ignored) {
                    // ignore
                }
            }
        }
    }

    /**
     * メッセージ本文を取得し、{@code {0}} 形式のプレースホルダを置換する。
     *
     * @param key    メッセージコード
     * @param values プレースホルダへ埋め込む値（可変長）
     * @return 置換後のメッセージ本文（キーが未定義の場合は {@code key} 自体）
     */
    public String getMessage(String key, Object... values) {
        String template = messages.getProperty(key);
        if (template == null) {
            return key;
        }
        if (values == null || values.length == 0) {
            return template;
        }
        return new MessageFormat(template).format(values);
    }
}
