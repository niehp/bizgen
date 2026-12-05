import ResizableCard from './ResizableCard.jsx';

const FIELDS = [
  { key: 'applicationId', label: 'applicationId', hint: 'アプリケーション ID' },
  { key: 'moduleId', label: 'moduleId', hint: 'モジュール ID' },
  { key: 'usecaseId', label: 'usecaseId', hint: 'ユースケース ID' },
  { key: 'featureId', label: 'featureId', hint: '機能 ID' },
];

export default function HeaderForm({ header, onChange, collapsed, onToggle, height, onHeightChange }) {
  const set = (key, value) => onChange({ ...header, [key]: value });
  const layoutName = ['applicationId', 'moduleId', 'usecaseId', 'featureId']
    .map((k) => header?.[k] || '').join('_');
  return (
    <ResizableCard
      id="header"
      className="pg-header"
      title="header · 画面情報"
      subtitle="4 つの ID と画面名を入力し、普通页面 / 对话框を選択します（1 行表示・高さ調整可・隠す可）"
      badge={<span className="pg-badge mono">layout name = {layoutName || '—'}</span>}
      collapsed={collapsed} onToggle={onToggle}
      height={height} onHeightChange={onHeightChange}
      minHeight={56} maxHeight={320}
    >
      <div className="pg-form-grid">
        {FIELDS.map((f) => (
          <label key={f.key} className="pg-field">
            <span>{f.label}</span>
            <input className="pg-input mono" value={header?.[f.key] || ''}
              placeholder={f.hint} onChange={(e) => set(f.key, e.target.value)} />
          </label>
        ))}
        <label className="pg-field">
          <span>画面名称</span>
          <input className="pg-input" value={header?.screenName || ''}
            placeholder="例：得意先メンテナンス画面"
            onChange={(e) => set('screenName', e.target.value)} />
        </label>
        <label className="pg-field">
          <span>ページ種別</span>
          <select className="pg-select" value={header?.pageType || 'page'}
            onChange={(e) => set('pageType', e.target.value)}>
            <option value="page">普通页面</option>
            <option value="dialog">对话框</option>
          </select>
        </label>
      </div>
    </ResizableCard>
  );
}
