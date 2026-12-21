-- ============================================================
-- ProcedureKicker の biz job 定義（登録サンプル）
-- ============================================================
-- テーブル:
--   BIZ_JOB_CONFIG             : job 本体（componentClassName を保持）
--   BIZ_JOB_CONFIG_PARAMETER   : job パラメータ（key / value）
--   BIZ_JOB_CONFIG_NAME        : 表示名（ロケール別・任意）
--
-- framework は jobCd と companyCd で JobConfig を引き、
-- componentClassName から BatchSupport 実装を S2Container 経由で解決する。
-- ここで設定した parameter は BatchContext.getParameters() として
-- ProcedureKickerJob へ渡り、BatchParameterResolver が解析する。
--
-- ※ 既存環境では管理画面から同等の定義を登録してもよい。
-- ============================================================

-- ---- 1. job 本体 ----
-- componentClassName は必ずこの FQCN にする。
INSERT INTO BIZ_JOB_CONFIG (
    COMPANY_CD,
    JOB_CD,
    EXECUTE_USER_CD,
    COMPONENT_CLASS_NAME,
    VERSION_NO,
    CREATE_USER_CD,
    CREATE_DATE
) VALUES (
    'biz',                                                    -- 会社コード（環境に合わせる）
    'PROCEDURE_KICKER',                                       -- jobCd（jobnet から指定する job 識別子）
    'biz_batch_user',                                         -- 実行ユーザ
    'com.biz_integral.biz.p01vega.application.web.procedureKicker.ProcedureKickerJob',    -- BatchSupport 実装
    1,
    'biz_batch_user',
    CURRENT_TIMESTAMP
);

-- ---- 2. job パラメータ ----
-- sysId / jobnetId / jobId は SP の IN 引数に渡す値であり、
-- 同時に BFTM1020 の検索キー（system_id / jobnet_id / job_id）にもなる。
-- spName パラメータは「BFTM1020 反映前」の初期値として扱われ、
-- setDefaultCmdParams が BFTM1020 の JOB_OPT_KEY='spName' 行で上書きする
-- （VEGA 原コードと同じ順序）。よって下例の spName は -nCancel の復帰先に
-- なるだけで、実際に SP へ渡る値は BFTM1020 の値（または -n 指定値）である。
INSERT INTO BIZ_JOB_CONFIG_PARAMETER (
    COMPANY_CD, JOB_CD, PARAMETER_KEY, PARAMETER_VALUE, CREATE_USER_CD, CREATE_DATE
) VALUES ('biz', 'PROCEDURE_KICKER', 'spName',   'public.pkg.my_proc', 'biz_batch_user', CURRENT_TIMESTAMP);
INSERT INTO BIZ_JOB_CONFIG_PARAMETER (
    COMPANY_CD, JOB_CD, PARAMETER_KEY, PARAMETER_VALUE, CREATE_USER_CD, CREATE_DATE
) VALUES ('biz', 'PROCEDURE_KICKER', 'sysId',    'SYS01',              'biz_batch_user', CURRENT_TIMESTAMP);
INSERT INTO BIZ_JOB_CONFIG_PARAMETER (
    COMPANY_CD, JOB_CD, PARAMETER_KEY, PARAMETER_VALUE, CREATE_USER_CD, CREATE_DATE
) VALUES ('biz', 'PROCEDURE_KICKER', 'jobnetId', 'JOBNET01',           'biz_batch_user', CURRENT_TIMESTAMP);
INSERT INTO BIZ_JOB_CONFIG_PARAMETER (
    COMPANY_CD, JOB_CD, PARAMETER_KEY, PARAMETER_VALUE, CREATE_USER_CD, CREATE_DATE
) VALUES ('biz', 'PROCEDURE_KICKER', 'jobId',    'JOB01',              'biz_batch_user', CURRENT_TIMESTAMP);

-- ---- 3. 表示名（日本語・任意）----
INSERT INTO BIZ_JOB_CONFIG_NAME (
    COMPANY_CD, JOB_CD, LOCALE_ID, JOB_NAME, JOB_SHORT_NAME, JOB_SEARCH_NAME,
    CREATE_USER_CD, CREATE_DATE
) VALUES (
    'biz', 'PROCEDURE_KICKER', 'ja',
    'プロシージャ起動ジョブ', 'プロシージャ起動', 'プロシージャ起動',
    'biz_batch_user', CURRENT_TIMESTAMP
);
-- ※ BIZ_JOB_CONFIG_NAME には VERSION_NO 列は無い（@Version 未定義）ため含めない。

-- ============================================================
-- 補足: BatchStatus と framework の扱い
--   success (returnCd < warn)       -> COMMIT  / JobResult.SUCCESS
--   warning (warn <= cd < aec)      -> COMMIT  / JobResult.WARNING
--   error   (aec <= cd)             -> ROLLBACK / JobResult.ERROR
--   （本 job は独自接続のため commit/rollback は job 内で実施）
-- ============================================================
