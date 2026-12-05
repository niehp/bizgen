import React, { useCallback, useEffect, useState } from 'react';
import {
  extractVariables, renderTemplate, listTemplates, getTemplate,
  saveTemplate, deleteTemplate,
} from './api.js';
import TemplateEditor from './components/TemplateEditor.jsx';
import VariableForm from './components/VariableForm.jsx';
import OutputPanel from './components/OutputPanel.jsx';
import DbStudio from './db/DbStudio.jsx';
import ExcelStudio from './excel/ExcelStudio.jsx';
import JavaStudio from './java/JavaStudio.jsx';
import PageItemStudio from './pageitem/PageItemStudio.jsx';
import WidgetSpacingStudio from './widget/WidgetSpacingStudio.jsx';
import MaskatStudio from './maskat-studio/MaskatStudio.jsx';
import PageGenStudio from './maskat-pagegen/PageGenStudio.jsx';
import { getLayout, updateLayout, subscribeLayout } from './maskat-pagegen/layout-state.js';

const viewFromHash = () => {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash === 'db') return 'db';
  if (hash === 'excel' || hash === 'mapping') return 'excel';
  if (hash === 'java' || hash === 'code') return 'java';
  if (hash === 'pageitem' || hash === 'pageitem-excel') return 'pageitem';
  if (hash === 'spacing' || hash === 'widget-spacing' || hash === 'widget') return 'spacing';
  if (hash === 'maskat-editor' || hash === 'maskat-widget' || hash === 'maskat') return 'maskat-editor';
  if (hash === 'maskat-page-gen' || hash === 'pagegen') return 'maskat-pagegen';
  return 'template';
};

const EMPTY_EXTRACTION = {
  variables: [],
  meta: { title: '', description: '', outputExt: 'txt', keepFirstCase: false },
  caseVars: {
    enabled: true, upper: 'Upper', lower: 'Lower',
    pascal: 'Pascal', camel: 'Camel', upperSnake: 'UpperSnake', snake: 'Snake',
  },
  derivedVariables: [],
  stats: { unique: 0, occurrences: 0, types: {}, derived: 0, derivedUsed: 0, multi: 0, hasFrontMatter: false },
  warnings: [],
};

const EMPTY_RESULT = {
  code: '', missing: [], unused: [], replaced: 0, outputExt: 'txt',
  stats: { lines: 0, chars: 0 },
};

const STARTER = `---
title: 新しいテンプレート
outputExt: txt
vars:
  target:
    label: 対象名
    default: sample
---
Hello {{target}}!
`;

export default function App() {
  const [templates, setTemplates] = useState([]);
  const [currentId, setCurrentId] = useState('');
  const [name, setName] = useState('');
  const [template, setTemplate] = useState('');
  const [extraction, setExtraction] = useState(EMPTY_EXTRACTION);
  const [values, setValues] = useState({});
  const [transforms, setTransforms] = useState({});
  const [expansions, setExpansions] = useState({});
  const [table, setTable] = useState({ enabled: true, rows: [] });
  const [keepFirstCase, setKeepFirstCase] = useState(false);
  const [result, setResult] = useState(EMPTY_RESULT);
  const [status, setStatus] = useState({ type: 'info', text: '準備中…' });
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState(viewFromHash);
  const [layout, setLayout] = useState(getLayout);

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // 顶部导航折叠状态与页面生成器共享（专注模式下强制收起）
  useEffect(() => subscribeLayout(setLayout), []);

  const go = useCallback((next) => {
    window.location.hash = next === 'db' ? '#db'
      : next === 'excel' ? '#excel'
        : next === 'java' ? '#java'
          : next === 'pageitem' ? '#pageitem'
            : next === 'spacing' ? '#widget-spacing'
              : next === 'maskat-editor' ? '#maskat-editor'
                : next === 'maskat-pagegen' ? '#maskat-page-gen' : '#template';
    setView(next);
  }, []);

  const refresh = useCallback(async () => {
    const r = await listTemplates();
    setTemplates(r.templates || []);
    return r.templates || [];
  }, []);

  const loadTemplate = useCallback(async (id) => {
    const r = await getTemplate(id);
    if (!r.found || !r.template) throw new Error('テンプレートが見つかりません');
    setCurrentId(id);
    setName(r.template.name);
    setTemplate(r.template.content);
    setValues({});
    setTransforms({});
    setExpansions({});
    // 初期行のシードは廃止。テンプレート切替時は空の TABLE から始める。
    setTable({ enabled: true, rows: [] });
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const list = await refresh();
        const requested = new URLSearchParams(window.location.search).get('tpl');
        const chosen = (requested && list.find((t) => t.id === requested)) || list[0];
        if (chosen) {
          await loadTemplate(chosen.id);
          setStatus({ type: 'ok', text: `「${chosen.name}」を読み込みました` });
        } else {
          setTemplate(STARTER);
          setName('無題テンプレート');
          setStatus({ type: 'info', text: 'テンプレートを新規作成しました' });
        }
      } catch (e) {
        setStatus({ type: 'error', text: 'API に接続できません: ' + e.message });
      }
    })();
  }, [refresh, loadTemplate]);

  // 模板变化 → 自动抽取变量。为什么保留已输入的值：改模板时用户往往只想增删个别变量，
  // 全部清空会丢失已完成的工作；这里只对新变量补默认值，旧值原样沿用（300ms 防抖避免逐字请求）。
  useEffect(() => {
    if (!template.trim()) {
      setExtraction(EMPTY_EXTRACTION);
      setResult(EMPTY_RESULT);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const r = await extractVariables(template);
        if (cancelled) return;
        setExtraction(r);
        setValues((prev) => {
          const next = {};
          for (const v of r.variables) {
            next[v.name] = Object.prototype.hasOwnProperty.call(prev, v.name)
              ? prev[v.name]
              : (v.type === 'boolean' ? v.default === 'true' : v.default);
          }
          return next;
        });
        setTransforms((prev) => {
          const next = {};
          for (const v of r.variables) {
            if (Object.prototype.hasOwnProperty.call(prev, v.name)) next[v.name] = prev[v.name];
          }
          return next;
        });
        setExpansions((prev) => {
          const next = {};
          for (const v of r.variables) {
            if (Object.prototype.hasOwnProperty.call(prev, v.name)) next[v.name] = prev[v.name];
            else if (v.multi) next[v.name] = { mode: 'values', enabled: true };
            else if (v.expand) next[v.name] = { mode: 'range', enabled: true };
          }
          return next;
        });
      } catch (e) {
        if (!cancelled) setStatus({ type: 'error', text: e.message });
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [template]);

  // 变量/表格任一变化 → 实时重算结果。为什么用防抖 + 序号取消：
  // 连续输入时避免每个字符都发请求，且丢弃过期响应，防止旧结果覆盖新结果。
  useEffect(() => {
    if (!template.trim()) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const r = await renderTemplate(template, values, transforms, expansions, {
          keepFirstCase,
          // 値の入力は TABLE のみ。常に TABLE モードで生成する。
          table: { ...(table || {}), enabled: true },
        });
        if (!cancelled) setResult(r);
      } catch (e) {
        if (!cancelled) setStatus({ type: 'error', text: e.message });
      }
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [template, values, transforms, expansions, keepFirstCase, table]);

  const handleTableChange = useCallback((next) => {
    setTable(next);
  }, []);

  // 文件导入若选择「首行作为单值」，用它覆盖各变量默认值，供 TABLE 空栏回退
  const handleImportValues = useCallback((patch) => {
    setValues((prev) => ({ ...prev, ...patch }));
  }, []);

  const toDefault = (v) => (v.type === 'boolean' ? v.default === 'true' : v.default);

  const handleResetAll = useCallback(() => {
    const next = {};
    for (const v of extraction.variables) next[v.name] = toDefault(v);
    setValues(next);
  }, [extraction.variables]);

  const handleSave = async () => {
    if (!name.trim()) {
      setStatus({ type: 'error', text: 'テンプレート名を入力してください' });
      return;
    }
    setSaving(true);
    try {
      const r = await saveTemplate(name.trim(), template);
      await refresh();
      setCurrentId(r.template.id);
      setStatus({
        type: 'ok',
        text: r.template.created ? `「${name}」を作成しました` : `「${name}」を更新しました`,
      });
    } catch (e) {
      setStatus({ type: 'error', text: e.message });
    } finally {
      setSaving(false);
    }
  };

  const handleNew = () => {
    setCurrentId('');
    setName('無題テンプレート');
    setTemplate(STARTER);
    setValues({});
    setTable({ enabled: true, rows: [] });
    setStatus({ type: 'info', text: '新規テンプレート。編集後に保存してください' });
  };

  const handleDelete = async () => {
    if (!currentId) return;
    if (!window.confirm(`「${name}」を削除しますか？`)) return;
    try {
      await deleteTemplate(currentId);
      const list = await refresh();
      if (list.length) await loadTemplate(list[0].id);
      else { handleNew(); }
      setStatus({ type: 'ok', text: '削除しました' });
    } catch (e) {
      setStatus({ type: 'error', text: e.message });
    }
  };

  const topbarCollapsed = layout.topbarCollapsed || layout.focus;
  const VIEW_LABELS = {
    template: 'テンプレート生成', db: 'DB メタデータ / SQL 生成', excel: 'Excel 取込 / INSERT 生成',
    java: 'Java 代码索引 / 检索', pageitem: '页面项目 → Maskat widget', spacing: 'Widget 间距计算',
    'maskat-editor': 'Maskat Widget 编辑器', 'maskat-pagegen': 'Maskat 页面生成器',
  };

  return (
    <div className="app">
      <header className={`topbar${topbarCollapsed ? ' is-collapsed' : ''}`}>
        <div className="brand">
          <span className="brand-mark" />
          <div>
            <h1>Template Studio</h1>
            <p>テンプレート変数 → 動的フォーム → コード生成</p>
          </div>
        </div>
        <button type="button" className="topbar-toggle"
          title={topbarCollapsed ? '展开导航' : '收起导航'}
          onClick={() => updateLayout({ topbarCollapsed: !topbarCollapsed })}>
          {topbarCollapsed ? `▸ ${VIEW_LABELS[view] || ''}` : '▾ 收起导航'}
        </button>

        <nav className="main-nav" aria-label="機能切替">
          <button
            type="button"
            className={`nav-item ${view === 'template' ? 'active' : ''}`}
            onClick={() => go('template')}
          >テンプレート生成</button>
          <button
            type="button"
            className={`nav-item ${view === 'db' ? 'active' : ''}`}
            onClick={() => go('db')}
          >DB メタデータ / SQL 生成</button>
          <button
            type="button"
            className={`nav-item ${view === 'excel' ? 'active' : ''}`}
            onClick={() => go('excel')}
          >Excel 取込 / INSERT 生成</button>
          <button
            type="button"
            className={`nav-item ${view === 'java' ? 'active' : ''}`}
            onClick={() => go('java')}
          >Java 代码索引 / 检索</button>
          <button
            type="button"
            className={`nav-item ${view === 'pageitem' ? 'active' : ''}`}
            onClick={() => go('pageitem')}
          >页面项目 → Maskat widget</button>
          <button
            type="button"
            className={`nav-item ${view === 'spacing' ? 'active' : ''}`}
            onClick={() => go('spacing')}
          >Widget 间距计算</button>
          <button
            type="button"
            className={`nav-item ${view === 'maskat-editor' ? 'active' : ''}`}
            onClick={() => go('maskat-editor')}
          >Maskat Widget 编辑器</button>
          <button
            type="button"
            className={`nav-item ${view === 'maskat-pagegen' ? 'active' : ''}`}
            onClick={() => go('maskat-pagegen')}
          >Maskat 页面生成器</button>
        </nav>

        {view === 'template' ? <div className="topbar-actions">
          <select
            className="control template-select"
            value={currentId}
            onChange={(e) => {
              const id = e.target.value;
              if (!id) return handleNew();
              loadTemplate(id).catch((err) => setStatus({ type: 'error', text: err.message }));
            }}
          >
            <option value="">（新規作成）</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <input
            className="control name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="テンプレート名"
            aria-label="テンプレート名"
          />
          <button type="button" className="btn btn-ghost" onClick={handleNew}>新規</button>
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? '保存中…' : '保存'}
          </button>
          <button type="button" className="btn btn-danger-ghost" onClick={handleDelete} disabled={!currentId}>削除</button>
        </div> : <div className="topbar-actions">
          <span className="nav-context">
            {view === 'db'
              ? 'DB 接続 → メタデータ JSON → 結合 / UPDATE / DELETE SQL'
              : view === 'excel'
                ? 'Excel 取込 → 列マッピング JSON → INSERT SQL（1 テーブル = 1 JSON）'
                : view === 'java'
                  ? 'JAR / 全ファイル → SQLite + FTS5 索引 → 9 項目検索（増分スキャン · 多階層 Group · 包名/后缀/大小写/数据源过滤）'
                  : view === 'pageitem'
                    ? '图片/剪贴板 → 项目名 TOP LEFT WIDTH · Excel 双 Sheet → widget 列表 → Maskat widget（/maskat-spec 驱动 · 自动保存 JSON）'
                    : view === 'spacing'
                      ? 'XML widget 列表 → 指定间隔 → 逐行重算 left → 复制结果回 Maskat 定义'
                      : view === 'maskat-editor'
                        ? 'bindingConfiguration_*.json 驱动 → 增删 widget / 属性编辑 / 拖拽实时预览 → layout.xml 等四件套'
                        : view === 'maskat-pagegen'
                          ? '画面情報 + widget 行（类型/名称/字数）→ spec 驱动生成普通页面 / 对话框 layout.xml（SQLite 保存方案）'
                          : 'テンプレート入力 → 変数を TABLE で入力 → 全件のコードを表示（6 種類の命名規則変数を自動生成）'}
          </span>
        </div>}
      </header>

      {view === 'db' ? <DbStudio onStatus={setStatus} />
        : view === 'excel' ? <ExcelStudio onStatus={setStatus} />
          : view === 'java' ? <JavaStudio onStatus={setStatus} />
            : view === 'pageitem' ? <PageItemStudio onStatus={setStatus} />
              : view === 'spacing' ? <WidgetSpacingStudio onStatus={setStatus} />
                : view === 'maskat-editor' ? <MaskatStudio onStatus={setStatus} />
                  : view === 'maskat-pagegen' ? <PageGenStudio onStatus={setStatus} />
                    : <main className="workspace">
        <TemplateEditor template={template} onChange={setTemplate} extraction={extraction} />
        <VariableForm
          variables={extraction.variables}
          values={values}
          transforms={transforms}
          expansions={expansions}
          caseVars={extraction.caseVars}
          keepFirstCase={keepFirstCase}
          metaKeep={Boolean(extraction.meta.keepFirstCase)}
          onKeepFirstCaseChange={setKeepFirstCase}
          table={table}
          onTableChange={handleTableChange}
          onImportValues={handleImportValues}
          onResetAll={handleResetAll}
        />
        <OutputPanel result={result} />
      </main>}

      <footer className={`statusbar status-${status.type}`}>
        <span className="status-dot" />
        <span>{status.text}</span>
        <span className="spacer" />
        <span className="status-tech">React · Node.js / Express</span>
      </footer>
    </div>
  );
}
