/*
 * Copyright (c) 2026 JSOL Corporation. All rigths reserved.
 */

package com.biz_integral.biz.p01vega.domain.dao.procedureKicker;

import org.seasar.framework.exception.SQLRuntimeException;

import com.biz_integral.biz.p01vega.core.exception.VegaOptionLookupException;

import org.seasar.extension.jdbc.JdbcManager;
import javax.annotation.Resource;
import java.sql.SQLException;
import java.sql.SQLSyntaxErrorException;
import java.util.List;
import java.util.Map;

/**
 * オプション情報（BFTM1020）取得 DAO。
 *
 * <p>反コンパイルソース {@code VEGA2PreLogic02#getDefaultCmdParams} が
 * {@code queryDAO.executeForMapList("VEGA2CORE.Option", context)} で実行していた
 * クエリを、biz フレームワークの {@link JdbcManager} で実装したもの。
 * {@code selectBySql(Map.class, ...)} は S2Dao の MapListResultSetHandler を通り、
 * {@code List<Map>} を返す（旧 queryDAO の executeForMapList と同じ形）。</p>
 *
 * <pre>
 * SELECT job_opt_key AS JOB_OPT_KEY, job_opt_val AS JOB_OPT_VAL
 * FROM bftm1020
 * WHERE system_id = ? AND jobnet_id = ? AND job_id = ?
 * </pre>
 *
 * <p>SQL 文法エラー（旧 {@code BadSqlGrammarException}）は
 * {@link VegaOptionLookupException#isSyntaxError()} を立てて呼び出し側へ渡し、
 * PreLogic02 が WARN({@code W_OPTION_LOOKUP_FAILED}) を出す。
 * それ以外の SQL 失敗はそのまま再スローする（元コードと同じ分岐）。</p>
 *
 * @author HAIPING NIE
 */
public class VegaOptionDao {

    /**
     * 既定設定で {@link VegaOptionDao} を生成する。
     * {@code jdbcManager} と SQL は dicon から注入される。
     */
    public VegaOptionDao() {
    }

    /** framework の dicon が提供する jdbcManager（@Resource で注入）。 */
    @Resource(name = "jdbcManager")
    private JdbcManager jdbcManager;

    /** dicon から注入する {@code VEGA2CORE.Option} の SQL（? は 3 つのバインド変数）。 */
    private String optionSql;

    /**
     * オプション取得 SQL（{@code VEGA2CORE.Option}）を設定する。
     *
     * @param optionSql バインド変数 3 個（{@code ?}）を持つ SELECT 文
     */
    public void setOptionSql(String optionSql) {
        this.optionSql = optionSql;
    }

    /**
     * BFTM1020 からオプション一覧を取得する。
     *
     * @param vegaSysId    システムID（{@code system_id} のバインド値）
     * @param vegaJobnetId ジョブネットID（{@code jobnet_id} のバインド値）
     * @param vegaJobId    ジョブID（{@code job_id} のバインド値）
     * @return {@code JOB_OPT_KEY} / {@code JOB_OPT_VAL} をキーに持つ Map のリスト
     * @throws VegaOptionLookupException SQL 実行失敗（{@link VegaOptionLookupException#isSyntaxError()} で文法エラーを判別）
     */
    public List<Map<String, Object>> selectOptions(
            String vegaSysId, String vegaJobnetId, String vegaJobId) {
        try {
            // selectBySql(Map.class, ...) は MapListResultSetHandler により
            // 列ラベルをキーに持つ Map の List を返す（型引数は raw で返るため再キャスト）。
            List<?> raw = jdbcManager
                    .selectBySql(Map.class, optionSql,
                            vegaSysId, vegaJobnetId, vegaJobId)
                    .getResultList();
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> list = (List<Map<String, Object>>) raw;
            return list;
        } catch (SQLRuntimeException e) {
            boolean syntax = isSyntaxError(e);
            throw new VegaOptionLookupException(
                    "BFTM1020 からのオプション取得に失敗しました", e, syntax);
        }
    }

    /** 例外チェーンを辿り、SQLSyntaxErrorException（SQLState クラス 42）が原因か判定する。 */
    private static boolean isSyntaxError(Throwable e) {
        Throwable cur = e;
        while (cur != null) {
            if (cur instanceof SQLSyntaxErrorException) {
                return true;
            }
            if (cur instanceof SQLException) {
                String state = ((SQLException) cur).getSQLState();
                if (state != null && state.startsWith("42")) {
                    return true;
                }
            }
            cur = cur.getCause();
        }
        return false;
    }
}
