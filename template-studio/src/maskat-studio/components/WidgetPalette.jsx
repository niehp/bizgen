import { useMemo, useState } from 'react';

/** 左侧控件面板：标签全部来自 spec，可点击添加或拖到画布。 */
export default function WidgetPalette({ groups = [], onAdd, spec }) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups.map((g) => ({
      ...g,
      items: g.items.filter((it) =>
        `${it.tag} ${it.label} ${it.widget} ${it.className}`.toLowerCase().includes(q)),
    })).filter((g) => g.items.length);
  }, [groups, query]);

  const total = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <section className="ms-card ms-palette">
      <div className="ms-card-head">
        <div>
          <h2>控件面板</h2>
          <p>{total} 个 spec 标签 · 点击添加 / 拖到画布</p>
        </div>
      </div>
      <input
        className="ms-input ms-search"
        value={query}
        placeholder="搜索标签，如 textBox / ボタン"
        onChange={(e) => setQuery(e.target.value)}
        aria-label="搜索 widget 标签"
      />
      <div className="ms-palette-list">
        {filtered.map((g) => (
          <div key={g.id} className="ms-palette-group">
            <div className="ms-group-title">{g.label}<span>{g.items.length}</span></div>
            {g.items.map((it) => (
              <button
                type="button"
                key={it.tag}
                className="ms-palette-item"
                draggable
                title={`${it.tag}${it.className ? ` · ${it.className}` : ''}${it.required.length ? `\n必填: ${it.required.join(', ')}` : ''}`}
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-maskat-tag', it.tag);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => onAdd(it.tag)}
              >
                <span className={`ms-kind ms-kind-${it.control}`}>{it.control === 'input' ? '输' : it.control === 'choice' ? '选' : '其'}</span>
                <span className="ms-palette-label">{it.label}</span>
                <code>{it.tag}</code>
              </button>
            ))}
          </div>
        ))}
        {!filtered.length && <p className="ms-empty">没有匹配的标签</p>}
      </div>
      <div className="ms-palette-foot">
        spec: {(spec?.fileStats || []).map((f) => f.file.replace('bindingConfiguration_', '').replace('.json', '')).join(' / ') || '未加载'}
      </div>
    </section>
  );
}
