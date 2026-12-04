import { canNest, descendantUids, effectiveAttrs } from '../../../shared/maskat-editor.js';

const GEOMETRY = ['top', 'left', 'width', 'height'];
const asBool = (v) => v === true || v === 'true';

function AttrField({ name, def, value, changed, onChange }) {
  const a = def.attributes[name] || {};
  const hint = a.defaultValue === undefined ? '未设置（不写入 XML）' : `默认 ${String(a.defaultValue)}（不写入 XML）`;
  const common = {
    className: `ms-input ${changed ? 'ms-attr-changed' : ''}`,
    value: value ?? '',
    title: hint,
  };
  if (a.type === 'boolean') {
    return (
      <label className="ms-check-row">
        <input type="checkbox" checked={asBool(value)} onChange={(e) => onChange(e.target.checked ? 'true' : 'false')} />
        <span>{name}</span>
        {changed && <em className="ms-changed-mark">改</em>}
        {a.required && <em>*</em>}
      </label>
    );
  }
  if (Array.isArray(a.values) && a.values.length) {
    return (
      <label className="ms-field">
        <span>{name}{changed && <em className="ms-changed-mark">改</em>}{a.required && <em>*</em>}</span>
        <select {...common} onChange={(e) => onChange(e.target.value)}>
          <option value="">（继承默认）</option>
          {!a.values.includes(value) && value !== '' && <option value={value}>{value}</option>}
          {a.values.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
      </label>
    );
  }
  return (
    <label className="ms-field">
      <span>{name}{changed && <em className="ms-changed-mark">改</em>}{a.required && <em>*</em>}</span>
      <input
        {...common}
        type={a.type === 'number' ? 'number' : 'text'}
        placeholder={hint}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** 右侧属性面板：属性名、类型、枚举、事件全部由当前 spec 决定；只写入被修改的属性。 */
export default function PropertyPanel({
  widget, program, spec, onChange, onDelete, onDuplicate, onReparent, issues = [],
}) {
  if (!widget) {
    return (
      <section className="ms-card ms-props">
        <div className="ms-card-head"><div><h2>属性</h2><p>選択中の widget はありません</p></div></div>
        <p className="ms-empty">画布上的控件，或在左侧控件面板点击添加。</p>
      </section>
    );
  }

  const def = spec.widgets[widget.tag] || { attributeNames: [], eventAttributes: [], requiredAttributes: [] };
  const tagOptions = (spec.positionableTags || Object.keys(spec.widgets))
    .filter((t) => spec.widgets[t]?.positionable);
  const attrs = def.attributeNames.filter((n) =>
    !GEOMETRY.includes(n) && n !== 'name' && !def.eventAttributes.includes(n));
  const primaryNames = attrs.filter((n) =>
    def.attributes[n]?.required || ['value', 'text', 'label', 'field', 'maxlength', 'disabled', 'readOnly', 'tooltip'].includes(n));
  const otherNames = attrs.filter((n) => !primaryNames.includes(n));
  const boundEvents = Object.keys(widget.events || {});
  const canStore = (def.children || []).includes('itemFileWriteStore');
  const effective = effectiveAttrs(widget, spec);
  const excluded = new Set(descendantUids(program, widget.uid));
  const parents = program.widgets.filter((w) =>
    !excluded.has(w.uid) && w.uid !== widget.uid && canNest(spec, w.tag, widget.tag));

  const setBox = (key, value) => {
    if (value === '') {
      onChange({ [key]: 0, sizeSet: { ...(widget.sizeSet || {}), [key]: false } });
      return;
    }
    onChange({
      [key]: Math.max(0, Number(value) || 0),
      sizeSet: { ...(widget.sizeSet || {}), [key]: true },
    });
  };
  const setAttr = (name, value) => {
    const next = { ...(widget.attrs || {}) };
    const d = def.attributes[name]?.defaultValue;
    if (value === '' || (d !== undefined && value === String(d))) delete next[name];
    else next[name] = value;
    onChange({ attrs: next });
  };
  const setEvent = (name, value) => {
    const events = { ...widget.events };
    if (value) events[name] = value;
    else delete events[name];
    onChange({ events });
  };

  return (
    <section className="ms-card ms-props">
      <div className="ms-card-head">
        <div>
          <h2>属性 <span className="ms-dim">#{widget.id}</span></h2>
          <p>{def.className || widget.tag}</p>
        </div>
      </div>

      {issues.length > 0 && (
        <div className="ms-issues">
          {issues.map((s, i) => <div key={i} className="ms-issue">{s}</div>)}
        </div>
      )}

      <div className="ms-props-scroll">
        <div className="ms-subhead">基本</div>
        <label className="ms-field">
          <span>标签 tag</span>
          <select className="ms-input" value={widget.tag} onChange={(e) => onChange({ tag: e.target.value })}>
            {tagOptions.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="ms-field">
          <span>name（识别名）</span>
          <input className="ms-input mono" value={widget.id} onChange={(e) => onChange({ id: e.target.value })} />
        </label>
        <label className="ms-field">
          <span>显示名</span>
          <input className="ms-input" value={widget.label} onChange={(e) => onChange({ label: e.target.value })} />
        </label>
        <label className="ms-field">
          <span>父容器（相对坐标基准）</span>
          <select
            className="ms-input"
            value={widget.parentUid || ''}
            onChange={(e) => onReparent(widget.uid, e.target.value)}
          >
            <option value="">（根 layout）</option>
            {parents.map((w) => <option key={w.uid} value={w.uid}>{w.id} · &lt;{w.tag}&gt;</option>)}
          </select>
        </label>
        <div className="ms-field-grid">
          <label className="ms-field"><span>left</span><input className="ms-input mono" type="number" value={widget.left} onChange={(e) => setBox('left', e.target.value)} /></label>
          <label className="ms-field"><span>top</span><input className="ms-input mono" type="number" value={widget.top} onChange={(e) => setBox('top', e.target.value)} /></label>
          <label className="ms-field"><span>width</span><input className="ms-input mono" type="number" value={widget.width} onChange={(e) => setBox('width', e.target.value)} /></label>
          <label className="ms-field"><span>height</span><input className="ms-input mono" type="number" value={widget.height} onChange={(e) => setBox('height', e.target.value)} /></label>
        </div>
        <p className="ms-hint">坐标为相对父容器的裸数字，不带 px；留空 width/height 表示不写入 XML。</p>

        <div className="ms-subhead">常用属性</div>
        {primaryNames.map((name) => (
          <AttrField
            key={name} name={name} def={def}
            value={effective[name]} changed={Object.prototype.hasOwnProperty.call(widget.attrs || {}, name)}
            onChange={(v) => setAttr(name, v)}
          />
        ))}
        {!primaryNames.length && <p className="ms-empty">该标签没有常用属性</p>}

        {otherNames.length > 0 && (
          <details className="ms-details">
            <summary>其它属性（{otherNames.length}）</summary>
            {otherNames.map((name) => (
              <AttrField
                key={name} name={name} def={def}
                value={effective[name]} changed={Object.prototype.hasOwnProperty.call(widget.attrs || {}, name)}
                onChange={(v) => setAttr(name, v)}
              />
            ))}
          </details>
        )}

        {canStore && (
          <>
            <div className="ms-subhead">候选项（每行一项）</div>
            <textarea
              className="ms-input ms-textarea"
              rows="4"
              value={(widget.options || []).join('\n')}
              placeholder="A:通常\nB:緊急"
              onChange={(e) => onChange({ options: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) })}
            />
          </>
        )}

        <div className="ms-subhead">事件（{boundEvents.length} 已绑定）</div>
        {boundEvents.map((name) => (
          <label className="ms-field" key={name}>
            <span>{name}</span>
            <input className="ms-input mono" value={widget.events[name]} onChange={(e) => setEvent(name, e.target.value)} />
          </label>
        ))}
        <details className="ms-details">
          <summary>全部可用事件（{def.eventAttributes.length}）</summary>
          {def.eventAttributes.map((name) => (
            <label className="ms-field" key={name}>
              <span>{name}</span>
              <input
                className="ms-input mono"
                placeholder="函数名（留空取消）"
                value={widget.events[name] || ''}
                onChange={(e) => setEvent(name, e.target.value)}
              />
            </label>
          ))}
        </details>
      </div>

      <div className="ms-props-actions">
        <button type="button" className="ms-btn" onClick={() => onDuplicate(widget.uid)}>复制</button>
        <button type="button" className="ms-btn ms-btn-danger" onClick={() => onDelete(widget.uid)}>删除 widget</button>
      </div>
    </section>
  );
}
