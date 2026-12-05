/**
 * Maskat 页面生成器：header 入力 → widget 行 table → spec 驱动 layout.xml 生成。
 * header / body の変更は debounce で SQLite に自動保存する（保存名 = layout name）。
 * 保存ボタンは表示せず、spec は常にサーバ側で読み込む。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_HEADER, initialRows } from '../../shared/pagegen.js';
import * as api from './api.js';
import HeaderForm from './components/HeaderForm.jsx';
import WidgetTable from './components/WidgetTable.jsx';
import XmlFooter from './components/XmlFooter.jsx';
import { getLayout, updateLayout, subscribeLayout } from './layout-state.js';
import './pagegen.css';

const uid = () => `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const layoutNameOf = (header) => ['applicationId', 'moduleId', 'usecaseId', 'featureId']
  .map((k) => String(header?.[k] || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)).join('_');

export default function PageGenStudio({ onStatus }) {
  const [options, setOptions] = useState([]);
  const [nestRules, setNestRules] = useState({});
  const [dict, setDict] = useState({});
  const [header, setHeader] = useState(DEFAULT_HEADER);
  const [widgets, setWidgets] = useState([]);
  const [result, setResult] = useState({ xml: '', errors: [], warnings: [], layoutName: '' });
  const [pages, setPages] = useState([]);
  const [currentId, setCurrentId] = useState('');
  const [ready, setReady] = useState(false);
  const [saveState, setSaveState] = useState({ text: 'SQLite 自動保存の準備中…', type: 'info' });
  const [busy, setBusy] = useState(false);
  const [layout, setLayout] = useState(getLayout);
  const generateTimer = useRef(null);
  const saveTimer = useRef(null);
  const skipNextSave = useRef(false);
  const prevPageType = useRef(null);

  const tell = useCallback((text, type = 'info') => onStatus?.({ type, text }), [onStatus]);

  // 布局状态（顶部导航折叠由 App 订阅同一 store）
  useEffect(() => subscribeLayout(setLayout), []);
  const setPanel = (patch) => updateLayout(patch);
  const toggleFocus = () => {
    const next = !layout.focus;
    // 专注模式：强制收起 header/footer 与顶部导航；退出时三者各自恢复默认收起
    setPanel(next
      ? { focus: true, headerCollapsed: true, footerCollapsed: true, topbarCollapsed: true }
      : { focus: false, headerCollapsed: true, footerCollapsed: true, topbarCollapsed: true });
  };

  const refreshPages = useCallback(() => {
    api.listPages().then((r) => setPages(r.pages || [])).catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [specRes, dictRes] = await Promise.all([
          api.getSpec(),
          // 字典缺失不应阻塞页面生成
          api.getDict().catch(() => ({ entries: {} })),
        ]);
        if (!alive) return;
        setOptions(specRes.widgets || []);
        setNestRules(specRes.nestRules || {});
        setDict(dictRes.entries || {});
        const defaults = specRes.defaultHeader || DEFAULT_HEADER;

        // 起動時は SQLite の最新レコードを復元する（保存ボタン不要）
        let list = [];
        try { list = (await api.listPages()).pages || []; } catch { /* ignore */ }
        if (!alive) return;
        setPages(list);
        let restored = null;
        if (list.length) {
          try { restored = (await api.getPage(list[0].id)).page; } catch { /* ignore */ }
        }
        if (!alive) return;
        if (restored?.header && Array.isArray(restored.widgets)) {
          skipNextSave.current = true;
          setHeader(restored.header);
          prevPageType.current = restored.header.pageType === 'dialog' ? 'dialog' : 'page';
          setWidgets(restored.widgets.map((w) => ({
            ...w, level: Number(w.level || 0), attrs: w.attrs || {}, hidden: Boolean(w.hidden), uid: w.uid || uid(),
          })));
          setCurrentId(restored.id);
          setSaveState({ text: `SQLite から読込：${restored.name}`, type: 'ok' });
        } else {
          setHeader(defaults);
          prevPageType.current = defaults.pageType === 'dialog' ? 'dialog' : 'page';
          setWidgets(initialRows(defaults, specRes.widgets || [], defaults.pageType));
          setSaveState({ text: '4 つの ID を入力すると自動保存されます', type: 'info' });
        }
      } catch (e) {
        if (alive) tell(e.message, 'error');
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => { alive = false; };
  }, [tell]);

  // header / body の変更 → debounce で layout name を自然キーとして SQLite へ自動保存
  useEffect(() => {
    if (!ready) return undefined;
    if (skipNextSave.current) { skipNextSave.current = false; return undefined; }
    clearTimeout(saveTimer.current);
    setSaveState({ text: '入力を保存中…', type: 'info' });
    saveTimer.current = setTimeout(async () => {
      const name = layoutNameOf(header);
      if (name.split('_').filter(Boolean).length !== 4) {
        setSaveState({ text: '4 つの ID を入力すると自動保存されます', type: 'info' });
        return;
      }
      try {
        const saved = await api.autosave({ header, widgets });
        setCurrentId(saved.page.id);
        setSaveState({ text: `自動保存 ${new Date().toLocaleTimeString()} · ${saved.layoutName}`, type: 'ok' });
        refreshPages();
      } catch (e) {
        setSaveState({ text: `自動保存失敗：${e.message}`, type: 'error' });
      }
    }, 500);
    return () => clearTimeout(saveTimer.current);
  }, [header, widgets, ready, refreshPages]);

  // 入力変化 → Backend の権威生成で XML プレビューを更新（spec はサーバ側）
  useEffect(() => {
    if (!ready) return undefined;
    clearTimeout(generateTimer.current);
    generateTimer.current = setTimeout(() => {
      api.generate({ header, widgets })
        .then(setResult)
        .catch((e) => setResult({ xml: '', errors: [e.message], warnings: [] }));
    }, 220);
    return () => clearTimeout(generateTimer.current);
  }, [header, widgets, ready]);

  // titleBar 行の titleName は header の画面名称に追従させる
  useEffect(() => {
    if (!ready) return;
    setWidgets((prev) => {
      const target = prev.find((w) => w.tag === 'titleBar');
      if (!target || (target.attrs?.titleName || '') === (header.screenName || '')) return prev;
      return prev.map((w) => (w.tag === 'titleBar'
        ? { ...w, attrs: { ...(w.attrs || {}), titleName: header.screenName || '' } } : w));
    });
  }, [header.screenName, ready]);

  // ページ種別の切り替えで初期行を契約に合わせる：普通=titleBar+toolbar+contentPane、对话框=toolbar+contentPane
  useEffect(() => {
    if (!ready) return;
    const current = header.pageType === 'dialog' ? 'dialog' : 'page';
    if (prevPageType.current === null) { prevPageType.current = current; return; }
    if (prevPageType.current === current) return;
    prevPageType.current = current;
    setWidgets((prev) => {
      if (current === 'dialog') return prev.filter((w) => w.tag !== 'titleBar');
      if (prev.some((w) => w.tag === 'titleBar')) return prev;
      const [titleRow] = initialRows({ ...header, pageType: 'page' }, options, 'page');
      return titleRow ? [{ ...titleRow, uid: uid() }, ...prev] : prev;
    });
  }, [header, ready, options]);

  const handleLoad = async (id) => {
    if (!id) return;
    try {
      const r = await api.getPage(id);
      skipNextSave.current = true;
      setHeader(r.page.header || { ...DEFAULT_HEADER });
      prevPageType.current = r.page.header?.pageType === 'dialog' ? 'dialog' : 'page';
      setWidgets((r.page.widgets || []).map((w) => ({
        ...w, level: Number(w.level || 0), attrs: w.attrs || {}, hidden: Boolean(w.hidden), uid: w.uid || uid(),
      })));
      setCurrentId(r.page.id);
      tell(`已加载方案：${r.page.name}`);
    } catch (e) { tell(e.message, 'error'); }
  };

  const handleDelete = async () => {
    if (!currentId) { tell('没有已保存的方案', 'error'); return; }
    setBusy(true);
    try {
      await api.deletePage(currentId);
      setCurrentId('');
      refreshPages();
      tell('方案已删除');
    } catch (e) { tell(e.message, 'error'); }
    finally { setBusy(false); }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(result.xml || '');
      tell('XML 已复制到剪贴板');
    } catch { tell('复制失败，请手动选择文本', 'error'); }
  };

  const handleDownload = () => {
    const blob = new Blob([result.xml || ''], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    // 页面文件名固定为 {{featureId}}.xml
    const feature = String(header.featureId || '').replace(/[^A-Za-z0-9_-]/g, '');
    a.download = `${feature || result.layoutName || 'layout'}.xml`;
    a.click();
    URL.revokeObjectURL(url);
    tell(`已下载 ${a.download}`);
  };

  return (
    <div className={`pg-studio${layout.focus ? ' is-focus' : ''}`}>
      <div className="pg-toolbar">
        <label className="pg-inline">自动保存名
          <span className="pg-save-name mono">{layoutNameOf(header) || '—'}</span>
        </label>
        <span className={`pg-save-state pg-save-${saveState.type}`}>{saveState.text}</span>
        <span className="pg-spacer" />
        <label className="pg-inline">加载
          <select className="pg-select" value={currentId}
            onChange={(e) => handleLoad(e.target.value)}>
            <option value="">— 选择已保存方案 —</option>
            {pages.map((p) => <option key={p.id} value={p.id}>{p.name}（{p.pageType === 'dialog' ? '对话框' : '普通页面'}）</option>)}
          </select>
        </label>
        <button type="button" className="pg-btn pg-btn-danger" disabled={busy || !currentId} onClick={handleDelete}>删除保存</button>
        <button type="button" className={`pg-btn${layout.focus ? ' pg-btn-primary' : ''}`}
          title={layout.focus ? '退出专注模式（恢复各面板）' : '专注模式（折叠 header/footer/导航，表格吃满全屏）'}
          onClick={toggleFocus}>{layout.focus ? '退出专注' : '专注模式'}</button>
        <span className="pg-spec-note">{options.length} 个 spec widget · SQLite 自动保存</span>
      </div>

      <HeaderForm header={header} onChange={setHeader}
        collapsed={layout.focus || layout.headerCollapsed}
        onToggle={(v) => setPanel({ headerCollapsed: v })}
        height={layout.headerHeight}
        onHeightChange={(v) => setPanel({ headerHeight: v })} />
      <WidgetTable widgets={widgets} options={options} nestRules={nestRules} dict={dict} onChange={setWidgets}
        focus={layout.focus} bodyHeight={layout.bodyHeight}
        onBodyHeightChange={(v) => setPanel({ bodyHeight: v })} />
      <XmlFooter
        xml={result.xml}
        errors={result.errors}
        warnings={result.warnings}
        busy={busy}
        onCopy={handleCopy}
        onDownload={handleDownload}
        collapsed={layout.focus || layout.footerCollapsed}
        onToggle={(v) => setPanel({ footerCollapsed: v })}
        height={layout.footerHeight}
        onHeightChange={(v) => setPanel({ footerHeight: v })} />
    </div>
  );
}
