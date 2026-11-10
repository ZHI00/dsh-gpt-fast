window.__ModuleLoader__.load({
  id: 'dsh-gpt-fast-local',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const PKG = 'dsh-gpt-fast-local';
    const NS = 'gpt-fast-controls';
    const dicts = {
      zh: {
        title: 'Fast 模式', enabled: '已开启', disabled: '已关闭', ready: '监听器已注册', unavailable: '监听器未就绪',
        injections: '注入次数', skipped: '未处理次数', models: '适用模型', loading: '正在读取状态', failed: '状态读取失败',
        retry: '重试', saving: '正在更新', commands: '命令', on: '开启 Fast', off: '关闭 Fast',
        status: '查看状态', proxyStatus: '运行状态', changeFailed: '更新失败，请重试', hint: '注入次数不代表上游实际服务等级。', switchLabel: 'Fast 模式',
        modelTitle: 'Fast 适用模型', modelHelp: '勾选精确模型，或输入模型 ID 关键词；满足任一条件即可匹配。', catalogLoading: '正在读取模型列表…', catalogFailed: '模型列表读取失败，仍可使用关键词。', keywords: '模型关键词（每行一个，不区分大小写）', keywordPlaceholder: '例如：gpt-6.1', saveModels: '保存模型设置', saved: '已保存', noModels: '没有可选择的模型', modelSaveFailed: '模型设置保存失败，请重试'
      },
      en: {
        title: 'Fast mode', enabled: 'On', disabled: 'Off', ready: 'Request handler ready', unavailable: 'Request handler unavailable',
        injections: 'Injections', skipped: 'Unhandled', models: 'Models', loading: 'Loading status', failed: 'Could not load status',
        retry: 'Retry', saving: 'Updating', commands: 'Commands', on: 'Enable Fast', off: 'Disable Fast',
        status: 'Show status', proxyStatus: 'Handler status', changeFailed: 'Update failed. Try again.', hint: 'Injections do not confirm the upstream service tier.', switchLabel: 'Fast mode',
        modelTitle: 'Fast models', modelHelp: 'Select exact models or enter model ID keywords. Either condition can match.', catalogLoading: 'Loading models…', catalogFailed: 'Could not load models. You can still use keywords.', keywords: 'Model keywords (one per line, case insensitive)', keywordPlaceholder: 'For example: gpt-6.1', saveModels: 'Save model settings', saved: 'Saved', noModels: 'No models available', modelSaveFailed: 'Could not save model settings. Try again.'
      }
    };

    function endpoint(action) {
      return new URL(`api/dsh-gpt-fast/${action}`, document.baseURI).pathname;
    }

    function ModelSettings({ data, t, onSaved }) {
      const [selected, setSelected] = React.useState(data.models);
      const [keywords, setKeywords] = React.useState(data.keywords.join('\n'));
      const [catalog, setCatalog] = React.useState(null);
      const [catalogError, setCatalogError] = React.useState(false);
      const [saving, setSaving] = React.useState(false);
      const [message, setMessage] = React.useState('');

      React.useEffect(() => {
        let alive = true;
        fetch(endpoint('catalog'), { credentials: 'same-origin', cache: 'no-store' })
          .then((response) => { if (!response.ok) throw new Error('catalog'); return response.json(); })
          .then((value) => { if (alive) setCatalog(value.models); })
          .catch(() => { if (alive) setCatalogError(true); });
        return () => { alive = false; };
      }, []);

      async function save() {
        setSaving(true);
        setMessage('');
        try {
          const response = await fetch(endpoint('models'), {
            method: 'POST', credentials: 'same-origin', cache: 'no-store',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ models: selected, keywords: [...new Set(keywords.split('\n').map((item) => item.trim()).filter(Boolean))] })
          });
          if (!response.ok) throw new Error('save');
          const value = await response.json();
          setKeywords(value.keywords.join('\n'));
          onSaved(value);
          setMessage(t('saved'));
        } catch {
          setMessage(t('modelSaveFailed'));
        } finally {
          setSaving(false);
        }
      }

      const models = [...(catalog ?? []), ...selected.filter((id) => !(catalog ?? []).some((model) => model.id === id)).map((id) => ({ id, name: id }))];
      return h('div', { style: { display: 'grid', gap: 9, paddingTop: 6, borderTop: '1px solid rgba(127,127,127,0.25)' } },
        h('div', { style: { fontSize: 13, fontWeight: 600 } }, t('modelTitle')),
        h('div', { style: { fontSize: 12, opacity: 0.7 } }, t('modelHelp')),
        !catalog && !catalogError ? h('div', { style: { fontSize: 12, opacity: 0.7 } }, t('catalogLoading')) : null,
        catalogError ? h('div', { role: 'status', style: { fontSize: 12, opacity: 0.7 } }, t('catalogFailed')) : null,
        models.length ? h('div', { style: { display: 'grid', gap: 7, maxHeight: 180, overflowY: 'auto' } }, models.map((model) =>
          h('label', { key: model.id, style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, overflowWrap: 'anywhere' } },
            h('input', { type: 'checkbox', checked: selected.includes(model.id), onChange: (event) => { setSelected(event.target.checked ? [...selected, model.id] : selected.filter((id) => id !== model.id)); setMessage(''); } }),
            h('span', null, model.name === model.id ? model.id : `${model.name} (${model.id})`)))) : catalog ? h('div', { style: { fontSize: 12, opacity: 0.7 } }, t('noModels')) : null,
        h('label', { style: { display: 'grid', gap: 6, fontSize: 12 } }, t('keywords'),
          h('textarea', { value: keywords, onChange: (event) => { setKeywords(event.target.value); setMessage(''); }, placeholder: t('keywordPlaceholder'), rows: 3, style: { width: '100%', boxSizing: 'border-box', resize: 'vertical', color: 'inherit', background: 'rgba(127,127,127,0.08)', border: '1px solid rgba(127,127,127,0.4)', borderRadius: 6, padding: 8, font: 'inherit' } })),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
          h('button', { type: 'button', disabled: saving || !data.ready, onClick: save, style: { padding: '6px 12px', borderRadius: 6, border: '1px solid rgba(127,127,127,0.4)', color: 'inherit', background: 'rgba(127,127,127,0.12)', cursor: saving || !data.ready ? 'not-allowed' : 'pointer' } }, saving ? t('saving') : t('saveModels')),
          message ? h('span', { role: 'status', style: { fontSize: 12 } }, message) : null)
      );
    }

    function Controls({ t }) {
      const [data, setData] = React.useState(null);
      const [error, setError] = React.useState('');
      const [pending, setPending] = React.useState(false);
      const alive = React.useRef(true);
      const busy = React.useRef(false);
      const sequence = React.useRef(0);

      async function refresh() {
        if (busy.current) return;
        const id = ++sequence.current;
        try {
          const response = await fetch(endpoint('status'), { credentials: 'same-origin', cache: 'no-store' });
          if (!response.ok) throw new Error('status');
          const value = await response.json();
          if (alive.current && id === sequence.current) { setData(value); setError(''); }
        } catch {
          if (alive.current && id === sequence.current) setError(t('failed'));
        }
      }

      async function change() {
        if (busy.current || !data?.ready) return;
        busy.current = true;
        sequence.current++;
        setPending(true);
        try {
          const response = await fetch(endpoint('enabled'), {
            method: 'POST', credentials: 'same-origin', cache: 'no-store',
            headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled: !data.enabled })
          });
          if (!response.ok) throw new Error('change');
          const value = await response.json();
          if (alive.current) { setData(value); setError(''); }
        } catch {
          if (alive.current) setError(t('changeFailed'));
        } finally {
          busy.current = false;
          if (alive.current) setPending(false);
        }
      }

      React.useEffect(() => {
        alive.current = true;
        refresh();
        const timer = setInterval(refresh, 4000);
        return () => { alive.current = false; sequence.current++; clearInterval(timer); };
      }, []);

      const row = (label, value) => h('div', { key: label, style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16, flexWrap: 'wrap', fontSize: 13 } },
        h('span', { style: { opacity: 0.7 } }, label), h('span', { style: { overflowWrap: 'anywhere', textAlign: 'right' } }, value));
      const command = (text, label) => h('div', { key: text, style: { display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'baseline', fontSize: 13 } },
        h('code', { style: { minWidth: 140, fontSize: 12 } }, text), h('span', { style: { opacity: 0.7 } }, label));
      const switchDisabled = pending || !data?.ready || Boolean(error);
      return h('section', { 'data-gpt-fast-controls': '', style: { display: 'grid', gap: 14, paddingTop: 4 } },
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 } },
          h('div', { style: { display: 'grid', gap: 4 } },
            h('div', { style: { fontSize: 14, fontWeight: 600 } }, t('title')),
            h('div', { style: { fontSize: 12, opacity: 0.7 }, 'aria-live': 'polite' }, pending ? t('saving') : !data ? t('loading') : data.enabled ? t('enabled') : t('disabled'))),
          h('button', {
            type: 'button', role: 'switch', 'aria-label': t('switchLabel'), 'aria-checked': Boolean(data?.enabled),
            disabled: switchDisabled, onClick: change,
            style: { width: 38, height: 22, padding: 2, borderRadius: 999, border: '1px solid rgba(127,127,127,0.45)', background: data?.enabled ? '#16a36a' : 'rgba(127,127,127,0.32)', cursor: switchDisabled ? 'not-allowed' : 'pointer', opacity: switchDisabled ? 0.55 : 1, display: 'flex', alignItems: 'center', justifyContent: data?.enabled ? 'flex-end' : 'flex-start', flexShrink: 0 }
          }, h('span', { style: { width: 16, height: 16, borderRadius: '50%', background: '#fff', display: 'block' } }))
        ),
        error ? h('div', { role: 'alert', style: { fontSize: 13, color: '#e17c6d' } }, error, ' ', h('button', { type: 'button', onClick: refresh, style: { background: 'transparent', color: 'inherit', border: 0, textDecoration: 'underline', cursor: 'pointer', padding: 0 } }, t('retry'))) : null,
        data ? h('div', { style: { display: 'grid', gap: 8 } },
          row(t('proxyStatus'), data.ready ? t('ready') : (data.error || t('unavailable'))),
          row(t('injections'), String(data.injections)),
          row(t('skipped'), String(data.skipped ?? 0)),
          row(t('models'), data.models?.join(', ') || '-'),
          h('div', { style: { fontSize: 12, opacity: 0.6 } }, t('hint'))
        ) : null,
        data ? h(ModelSettings, { data, t, onSaved: (value) => { sequence.current++; setData(value); } }) : null,
        h('div', { style: { display: 'grid', gap: 7, paddingTop: 3 } },
          h('div', { style: { fontSize: 13, fontWeight: 600 } }, t('commands')),
          command('/gpt-fast on', t('on')), command('/gpt-fast off', t('off')), command('/gpt-fast status', t('status')))
      );
    }

    return {
      name: PKG,
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, dicts), 'gpt-fast: locale');
        const fallback = ctx.locale.bind(NS);
        ctx.slots.inject('plugins.detail.section', () => ctx.slots.register(
          { name: 'plugins.detail.section', id: 'gpt-fast-controls', order: 50, locale: NS },
          ({ t, subject }) => {
            const pkg = typeof subject?.pkg === 'string' ? subject.pkg : subject?.pkg?.name;
            return subject?.kind === 'bundle' && pkg === PKG ? h(Controls, { t: t ?? fallback }) : null;
          }
        ));
      }
    };
  }
});
