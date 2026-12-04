/**
 * Maskat Widget 编辑器：spec 驱动的拖拽式画面设计器。
 *
 * - 左侧：bindingConfiguration_*.json 派生的真实 widget 标签（点击 / 拖入）
 * - 中间：绝对定位画布，拖拽移动、右下角缩放、预览模式
 * - 右侧：按 spec 属性类型渲染的属性面板（含事件、候选项）
 * - 底部：Node 端实时编译的 layout.xml / widgets.json / event.xml / page.js
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getSpec, getSample, getSampleLayout, listPrograms, getProgram, saveProgram, deleteProgram,
  parseXml, compileProgram,
} from './api.js';
import { createWidget, defaultNaming, descendantUids, widgetAbs } from '../../shared/maskat-editor.js';
import WidgetPalette from './components/WidgetPalette.jsx';
import OutlinePanel from './components/OutlinePanel.jsx';
import WidgetCanvas from './components/WidgetCanvas.jsx';
import PropertyPanel from './components/PropertyPanel.jsx';
import FilesPanel from './components/FilesPanel.jsx';
import './maskat-studio.css';

const STORAGE_KEY = 'maskat-widget-editor:v1';
const emptyProgram = (spec) => ({
  id: '',
  name: '無題の画面',
  layoutName: 'pageLayout',
  naming: defaultNaming(spec),
  canvas: { width: 900, height: 520, grid: 10, snap: true },
  widgets: [],
  layoutExtras: [],
});

export default function MaskatStudio({ onStatus }) {
  const [spec, setSpec] = useState(null);
  const [program, setProgram] = useState(emptyProgram());
  const [programs, setPrograms] = useState([]);
  const [selectedUid, setSelectedUid] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [preview, setPreview] = useState(false);
  const [showNaming, setShowNaming] = useState(false);
  const [compiled, setCompiled] = useState({ files: {}, validation: null });
  const [compileError, setCompileError] = useState('');
  const [busy, setBusy] = useState(false);
  const historyRef = useRef({ past: [], future: [] });
  const [historyState, setHistoryState] = useState({ undo: false, redo: false });
  const dragSnapshot = useRef(null);
  const fileInput = useRef(null);
  const compileSeq = useRef(0);

  const tell = useCallback((text, type = 'info') => onStatus?.({ type, text }), [onStatus]);

  const syncHistory = useCallback(() => {
    const h = historyRef.current;
    setHistoryState({ undo: h.past.length > 0, redo: h.future.length > 0 });
  }, []);

  const pushHistory = useCallback((snapshot) => {
    if (!snapshot) return;
    const h = historyRef.current;
    h.past.push(snapshot);
    if (h.past.length > 60) h.past.shift();
    h.future = [];
    syncHistory();
  }, [syncHistory]);

  const apply = useCallback((next, record = true) => {
    if (record) pushHistory(program);
    setProgram(next);
  }, [program, pushHistory]);

  /** 画布手柄拖拽时高频更新，不逐帧写入历史（快照由 onDragStart/onDragEnd 统一提交） */
  const resizeCanvas = useCallback((width, height) => {
    setProgram((prev) => ({ ...prev, canvas: { ...prev.canvas, width, height } }));
  }, []);

  const refreshPrograms = useCallback(() => {
    listPrograms().then((r) => setPrograms(r.programs || [])).catch(() => {});
  }, []);

  const updateNaming = useCallback((patch) => {
    const naming = { ...(program.naming || defaultNaming(spec)), ...patch };
    setProgram((prev) => ({ ...prev, naming }));
  }, [program.naming, spec]);

  const updatePrefixMap = useCallback((text) => {
    const map = {};
    for (const line of text.split(/[\n,;]+/)) {
      const m = /^\s*([A-Za-z][A-Za-z0-9_]*)\s*[:=]\s*([A-Za-z][A-Za-z0-9_]*)\s*$/.exec(line);
      if (m) map[m[1]] = m[2];
    }
    updateNaming({ namePrefixes: map });
  }, [updateNaming]);

  const selectFromOutline = useCallback((uid) => {
    setSelectedUid(uid);
    window.setTimeout(() => {
      document.querySelector(`[data-uid="${uid}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    }, 0);
  }, []);

  // 首次加载：spec + 已保存程序列表 + 上次工作状态（无则直接给示例画面）
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [specRes, listRes] = await Promise.all([getSpec(), listPrograms()]);
        if (cancelled) return;
        setSpec({
          widgets: specRes.widgets,
          palette: specRes.palette,
          positionableTags: specRes.meta.positionableTags,
          fileStats: specRes.meta.fileStats,
          namespace: specRes.meta.namespace || { prefix: '', uri: '' },
        });
        setPrograms(listRes.programs || []);
        let restored = null;
        try {
          restored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')?.program;
        } catch { /* 忽略损坏的本地快照 */ }
        if (!restored) {
          try { restored = (await getSample()).program; } catch { restored = null; }
        }
        if (!cancelled && restored) {
          const namingDefaults = defaultNaming({ namespace: specRes.meta.namespace });
          setProgram({
            ...restored,
            naming: { ...namingDefaults, ...(restored.naming || {}) },
          });
        }
      } catch (e) {
        tell(e.message || '加载 spec 失败', 'error');
      }
    })();
    return () => { cancelled = true; };
  }, [tell]);

  // 自动保存到浏览器，避免误刷新丢失设计
  useEffect(() => {
    if (!spec) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ program })); } catch { /* 容量不足时忽略 */ }
  }, [program, spec]);

  // 任何改动都触发 Node 端重新编译（防抖 260ms，丢弃过期响应）
  useEffect(() => {
    if (!spec) return undefined;
    const seq = ++compileSeq.current;
    const timer = setTimeout(async () => {
      try {
        const r = await compileProgram(program);
        if (seq !== compileSeq.current) return;
        setCompiled({ files: r.files || {}, validation: r.validation });
        setCompileError('');
      } catch (e) {
        if (seq !== compileSeq.current) return;
        setCompileError(e.message || '编译失败');
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [program, spec]);

  const selected = useMemo(
    () => program.widgets.find((w) => w.uid === selectedUid) || null,
    [program.widgets, selectedUid],
  );

  const issues = useMemo(() => {
    if (!selected) return [];
    const prefix = `${selected.id}(`;
    return [
      ...(compiled.validation?.errors || []),
      ...(compiled.validation?.warnings || []),
    ].filter((s) => s.startsWith(prefix));
  }, [compiled, selected]);

  const updateWidget = useCallback((uid, patch, options = {}) => {
    const next = {
      ...program,
      widgets: program.widgets.map((w) => (w.uid === uid ? { ...w, ...patch } : w)),
    };
    apply(next, options.history !== false);
  }, [program, apply]);

  const changeSelected = useCallback((patch) => {
    if (!selected) return;
    if (patch.tag && patch.tag !== selected.tag) {
      const fresh = createWidget(patch.tag, spec, {
      seq: program.widgets.length + 1,
      id: selected.id,
      label: selected.label,
      left: selected.left, top: selected.top,
      width: selected.width, height: selected.height,
      naming: program.naming,
      used: program.widgets.filter((w) => w.uid !== selected.uid).map((w) => w.id),
    });
      updateWidget(selected.uid, {
        tag: fresh.tag, widget: fresh.widget,
        attrs: fresh.attrs, events: {}, options: fresh.options,
      });
      tell(`标签已切换为 <${fresh.tag}>，属性按 spec 重新初始化`);
      return;
    }
    updateWidget(selected.uid, patch);
  }, [selected, spec, program.widgets, updateWidget, tell]);

  const addWidget = useCallback((tag, position, parentUid = '') => {
    if (!spec) return;
    const n = program.widgets.length;
    const pos = position || {
      left: 40 + (n % 4) * 180,
      top: 40 + Math.floor(n / 4) * 58,
    };
    const w = createWidget(tag, spec, {
      seq: n + 1, ...pos, parentUid,
      naming: program.naming,
      used: program.widgets.map((it) => it.id),
    });
    apply({ ...program, widgets: [...program.widgets, w] });
    setSelectedUid(w.uid);
    tell(`已添加 <${w.tag}> ${w.id}`);
  }, [spec, program, apply, tell]);

  const deleteWidget = useCallback((uid) => {
    const w = program.widgets.find((it) => it.uid === uid);
    if (!w) return;
    const gone = new Set(descendantUids(program, uid));
    apply({ ...program, widgets: program.widgets.filter((it) => !gone.has(it.uid)) });
    if (gone.has(selectedUid)) setSelectedUid(null);
    tell(`已删除 ${w.id}${gone.size > 1 ? ` 及其 ${gone.size - 1} 个子控件` : ''}`);
  }, [program, apply, selectedUid, tell]);

  const duplicateWidget = useCallback((uid) => {
    const w = program.widgets.find((it) => it.uid === uid);
    if (!w) return;
    const group = descendantUids(program, uid);
    const used = program.widgets.map((it) => it.id);
    const remap = new Map();
    for (const oldUid of group) {
      const src = program.widgets.find((it) => it.uid === oldUid);
      let id = oldUid === uid ? `${src.id}_copy` : src.id;
      let i = 2;
      while (used.includes(id)) id = `${src.id}_copy${i++}`;
      used.push(id);
      remap.set(oldUid, { uid: `${oldUid}_${Date.now().toString(36)}_${i}`, id });
    }
    const copies = group.map((oldUid) => {
      const src = program.widgets.find((it) => it.uid === oldUid);
      const meta = remap.get(oldUid);
      return {
        ...src, uid: meta.uid, id: meta.id,
        parentUid: src.parentUid && remap.has(src.parentUid) ? remap.get(src.parentUid).uid : src.parentUid,
        left: oldUid === uid ? Math.min(src.left + 20, program.canvas.width - 20) : src.left,
        top: oldUid === uid ? Math.min(src.top + 20, program.canvas.height - 20) : src.top,
        attrs: { ...src.attrs }, events: { ...src.events },
        options: [...(src.options || [])], extras: JSON.parse(JSON.stringify(src.extras || [])),
      };
    });
    apply({ ...program, widgets: [...program.widgets, ...copies] });
    setSelectedUid(remap.get(uid).uid);
    tell(`已复制为 ${remap.get(uid).id}${copies.length > 1 ? `（含 ${copies.length - 1} 个子控件）` : ''}`);
  }, [program, apply, tell]);

  /** 移动控件进出容器：保持画布绝对位置不变，重算相对父容器的 left/top */
  const reparentWidget = useCallback((uid, parentUid = '') => {
    const w = program.widgets.find((it) => it.uid === uid);
    if (!w || w.parentUid === parentUid) return;
    const abs = widgetAbs(program, uid);
    const base = parentUid ? widgetAbs(program, parentUid) : { left: 0, top: 0 };
    const parent = program.widgets.find((it) => it.uid === parentUid);
    const next = {
      ...program,
      widgets: program.widgets.map((it) => (it.uid === uid ? {
        ...it, parentUid,
        left: Math.max(0, Math.min(parent ? parent.width - 8 : program.canvas.width - 8, abs.left - base.left)),
        top: Math.max(0, Math.min(parent ? parent.height - 8 : program.canvas.height - 8, abs.top - base.top)),
      } : it)),
    };
    apply(next);
    tell(parent ? `已将 ${w.id} 放入 ${parent.id}` : `已将 ${w.id} 移回根布局`);
  }, [program, apply, tell]);

  /** 大纲上移/下移：在同级兄弟间交换顺序，保持树的父子关系 */
  const moveWidget = useCallback((uid, delta) => {
    const w = program.widgets.find((it) => it.uid === uid);
    if (!w) return;
    const indices = program.widgets
      .map((it, i) => (it.parentUid === w.parentUid ? i : -1))
      .filter((i) => i >= 0);
    const at = indices.indexOf(program.widgets.indexOf(w));
    const target = indices[at + delta];
    if (target === undefined) return;
    const widgets = [...program.widgets];
    [widgets[indices[at]], widgets[target]] = [widgets[target], widgets[indices[at]]];
    apply({ ...program, widgets });
    tell(`${w.id} 已${delta < 0 ? '上移' : '下移'}`);
  }, [program, apply, tell]);

  const undo = useCallback(() => {
    const h = historyRef.current;
    const prev = h.past.pop();
    if (!prev) return;
    h.future.push(program);
    setProgram(prev);
    syncHistory();
  }, [program, syncHistory]);

  const redo = useCallback(() => {
    const h = historyRef.current;
    const next = h.future.pop();
    if (!next) return;
    h.past.push(program);
    setProgram(next);
    syncHistory();
  }, [program, syncHistory]);

  // 键盘操作：输入框内不拦截；方向键微调、Delete 删除、Ctrl+Z/Y 撤销重做
  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || document.activeElement?.isContentEditable) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (!selectedUid) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteWidget(selectedUid); return; }
      const step = program.canvas.snap ? program.canvas.grid : 1;
      const moves = {
        ArrowLeft: [-step, 0], ArrowRight: [step, 0],
        ArrowUp: [0, -step], ArrowDown: [0, step],
      };
      const d = moves[e.key];
      if (!d) return;
      e.preventDefault();
      const w = program.widgets.find((it) => it.uid === selectedUid);
      if (!w) return;
      updateWidget(selectedUid, {
        left: Math.max(0, Math.min(program.canvas.width - w.width, w.left + d[0])),
        top: Math.max(0, Math.min(program.canvas.height - w.height, w.top + d[1])),
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedUid, program, deleteWidget, updateWidget, undo, redo]);

  const handleSave = async () => {
    setBusy(true);
    try {
      const r = await saveProgram({
        id: program.id || undefined,
        name: program.name,
        layoutName: program.layoutName,
        naming: program.naming,
        canvas: program.canvas,
        widgets: program.widgets,
        layoutExtras: program.layoutExtras,
      });
      setProgram((prev) => ({ ...prev, id: r.id }));
      refreshPrograms();
      tell(`已保存画面「${r.program.name}」`);
    } catch (e) {
      tell(e.message || '保存失败', 'error');
    } finally { setBusy(false); }
  };

  const handleLoad = async (id) => {
    if (!id) return;
    try {
      const r = await getProgram(id);
      setProgram(r.program);
      setSelectedUid(null);
      tell(`已载入「${r.program.name}」`);
    } catch (e) { tell(e.message, 'error'); }
  };

  const handleDeleteProgram = async () => {
    if (!program.id) { tell('当前画面尚未保存', 'error'); return; }
    if (!window.confirm(`删除已保存的画面「${program.name}」？`)) return;
    try {
      await deleteProgram(program.id);
      setProgram((prev) => ({ ...prev, id: '' }));
      refreshPrograms();
      tell('已删除保存的画面');
    } catch (e) { tell(e.message, 'error'); }
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const r = await parseXml(await file.text(), program.naming);
      setProgram({ ...emptyProgram(spec), ...r.program });
      setSelectedUid(null);
      tell(`已导入 ${r.program.widgets.length} 个 widget${r.warnings.length ? `（${r.warnings.length} 条提示）` : ''}`);
    } catch (err) { tell(err.message || 'XML 导入失败', 'error'); }
  };

  if (!spec) {
    return <div className="ms-root ms-loading">正在加载 /maskat-spec 中的 widget 定义…</div>;
  }

  return (
    <div className="ms-root">
      <div className="ms-toolbar">
        <div className="ms-toolbar-row">
          <select
            className="ms-select"
            value={program.id}
            onChange={(e) => handleLoad(e.target.value)}
            aria-label="已保存画面"
          >
            <option value="">（当前工作区）</option>
            {programs.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.widgetCount} 个</option>)}
          </select>
          <input
            className="ms-input ms-name"
            value={program.name}
            placeholder="画面名"
            onChange={(e) => setProgram({ ...program, name: e.target.value })}
            aria-label="画面名"
          />
          <input
            className="ms-input mono ms-layout-name"
            value={program.layoutName}
            placeholder="layout name"
            onChange={(e) => setProgram({ ...program, layoutName: e.target.value })}
            aria-label="layout name"
          />
          <button type="button" className="ms-btn" onClick={() => setProgram(emptyProgram(spec))}>新建</button>
          <button type="button" className="ms-btn" onClick={async () => {
            try { setProgram((await getSample()).program); setSelectedUid(null); tell('已加载简单示例'); }
            catch (e) { tell(e.message, 'error'); }
          }}>简单示例</button>
          <button type="button" className="ms-btn" title="从 maskat-spec/sampleLayout.xml 载入真实布局" onClick={async () => {
            try {
              const r = await getSampleLayout();
              setProgram(r.program);
              setSelectedUid(null);
              tell(`已载入 sampleLayout.xml（${r.program.widgets.length} 个 widget${r.warnings.length ? `，${r.warnings.length} 条提示` : ''}）`);
            } catch (e) { tell(e.message, 'error'); }
          }}>示例 layout.xml</button>
          <button type="button" className="ms-btn" onClick={() => fileInput.current?.click()}>导入 XML</button>
          <input ref={fileInput} type="file" accept=".xml,text/xml" hidden onChange={handleImport} />
          <button type="button" className="ms-btn ms-btn-primary" onClick={handleSave} disabled={busy}>{busy ? '保存中…' : '保存'}</button>
          <button type="button" className="ms-btn ms-btn-danger" onClick={handleDeleteProgram}>删除保存</button>
        </div>
        <div className="ms-toolbar-row ms-toolbar-second">
          <button type="button" className="ms-btn" onClick={undo} disabled={!historyState.undo} title="Ctrl+Z">撤销</button>
          <button type="button" className="ms-btn" onClick={redo} disabled={!historyState.redo} title="Ctrl+Y">重做</button>
          <label className="ms-inline">画布
            <input className="ms-input mono ms-num" type="number" min="320" max="4000" value={program.canvas.width}
              onChange={(e) => apply({ ...program, canvas: { ...program.canvas, width: Math.min(4000, Math.max(320, Number(e.target.value) || 320)) } })} />
            ×
            <input className="ms-input mono ms-num" type="number" min="240" max="4000" value={program.canvas.height}
              onChange={(e) => apply({ ...program, canvas: { ...program.canvas, height: Math.min(4000, Math.max(240, Number(e.target.value) || 240)) } })} />
          </label>
          <button type="button" className="ms-btn" title="按现有控件范围自动扩展画布"
            onClick={() => {
              const right = Math.max(0, ...program.widgets.map((w) => {
                const abs = widgetAbs(program, w.uid);
                return abs.left + w.width;
              }));
              const bottom = Math.max(0, ...program.widgets.map((w) => {
                const abs = widgetAbs(program, w.uid);
                return abs.top + w.height;
              }));
              apply({ ...program, canvas: {
                ...program.canvas,
                width: Math.min(4000, Math.max(320, Math.ceil(right / 10) * 10)),
                height: Math.min(4000, Math.max(240, Math.ceil(bottom / 10) * 10)),
              } });
            }}>适应内容</button>
          <label className="ms-inline">网格
            <input className="ms-input mono ms-num" type="number" min="1" value={program.canvas.grid}
              onChange={(e) => setProgram({ ...program, canvas: { ...program.canvas, grid: Math.max(1, Number(e.target.value) || 10) } })} />
          </label>
          <label className="ms-check-row"><input type="checkbox" checked={program.canvas.snap}
            onChange={(e) => setProgram({ ...program, canvas: { ...program.canvas, snap: e.target.checked } })} />吸附网格</label>
          <label className="ms-inline">缩放
            <select className="ms-select ms-num" value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((z) => <option key={z} value={z}>{Math.round(z * 100)}%</option>)}
            </select>
          </label>
          <button type="button" className={`ms-btn ${preview ? 'ms-btn-active' : ''}`} onClick={() => setPreview((v) => !v)}>
            {preview ? '退出预览' : '实时预览'}
          </button>
          <button type="button" className={`ms-btn ${showNaming ? 'ms-btn-active' : ''}`} onClick={() => setShowNaming((v) => !v)}>
            命名规则
          </button>
          <span className="ms-spacer" />
          <span className="ms-spec-note">{(spec.fileStats || []).length} 份 bindingConfiguration · {spec.positionableTags.length} 个可定位标签</span>
        </div>
        {showNaming && (
          <div className="ms-toolbar-row ms-toolbar-naming">
            <label className="ms-inline">命名空间前缀
              <input
                className="ms-input mono ms-num"
                value={program.naming?.prefix || ''}
                placeholder="im"
                onChange={(e) => updateNaming({ prefix: e.target.value })}
              />
            </label>
            <label className="ms-inline">xmlns URI
              <input
                className="ms-input mono ms-uri"
                value={program.naming?.uri || ''}
                placeholder="urn:maskat:layout（来自 maskat-spec.json）"
                onChange={(e) => updateNaming({ uri: e.target.value })}
              />
            </label>
            <label className="ms-inline ms-prefix-map">name 前缀
              <textarea
                className="ms-input mono"
                rows="2"
                value={Object.entries(program.naming?.namePrefixes || {}).map(([k, v]) => `${k}:${v}`).join('\n')}
                onChange={(e) => updatePrefixMap(e.target.value)}
                spellCheck={false}
              />
            </label>
            <span className="ms-spec-note">示例：text:txtbx → name="txtbx001"；spec 中写了 #namespace / xmlns 时自动带入</span>
          </div>
        )}
      </div>

      <div className="ms-main">
        <div className="ms-left">
          <OutlinePanel
            program={program}
            spec={spec}
            selectedUid={selectedUid}
            onSelect={selectFromOutline}
            onDelete={deleteWidget}
            onMove={moveWidget}
            onDuplicate={duplicateWidget}
          />
          <WidgetPalette groups={spec.palette || []} onAdd={addWidget} spec={spec} />
        </div>
        <WidgetCanvas
          program={program}
          spec={spec}
          selectedUid={selectedUid}
          onSelect={setSelectedUid}
          onAdd={addWidget}
          onWidgetChange={updateWidget}
          onReparent={reparentWidget}
          onDragStart={() => { dragSnapshot.current = program; }}
          onDragEnd={() => { pushHistory(dragSnapshot.current); dragSnapshot.current = null; }}
          onCanvasResize={resizeCanvas}
          zoom={zoom}
          preview={preview}
        />
        <PropertyPanel
          widget={selected}
          program={program}
          spec={spec}
          onChange={changeSelected}
          onDelete={deleteWidget}
          onDuplicate={duplicateWidget}
          onReparent={reparentWidget}
          issues={issues}
        />
      </div>

      <FilesPanel
        files={compiled.files}
        validation={compiled.validation}
        compileError={compileError}
        onStatus={tell}
      />
    </div>
  );
}
