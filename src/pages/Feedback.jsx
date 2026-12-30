import React, { useMemo, useState } from 'react';
import { MessageSquare, CheckCircle2, Clock, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import { sortBuses, formatDateTime } from '../lib/format.js';

const CATEGORIES = [
  { value: 'incorrect_route', key: 'feedback.cat.route' },
  { value: 'incorrect_timings', key: 'feedback.cat.timings' },
  { value: 'availability_issue', key: 'feedback.cat.availability' },
  { value: 'location_inaccuracy', key: 'feedback.cat.location' },
  { value: 'occupancy_issue', key: 'feedback.cat.occupancy' },
  { value: 'other', key: 'feedback.cat.other' },
];

const EMPTY = { category: '', description: '', busNo: '' };

export default function Feedback() {
  const { t, state, submitFeedback, removeFeedback, pushToast, lang } = useApp();
  const { buses } = useLive();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState(null);

  const sortedBuses = useMemo(() => sortBuses(buses), [buses]);

  const isOther = form.category === 'other';

  async function handleSubmit(e) {
    e.preventDefault();
    const desc = form.description.trim();
    if (!form.category && !form.busNo) {
      setError(t('feedback.needCategoryBus'));
      pushToast(t('feedback.needCategoryBus'), 'warning');
      return;
    }
    if (!form.category) {
      setError(t('feedback.needCategory'));
      pushToast(t('feedback.needCategory'), 'warning');
      return;
    }
    if (isOther && !form.busNo && desc.length < 5) {
      setError(t('feedback.needBusDesc'));
      pushToast(t('feedback.needBusDesc'), 'warning');
      return;
    }
    if (!form.busNo) {
      setError(t('feedback.needBus'));
      pushToast(t('feedback.needBus'), 'warning');
      return;
    }
    if (isOther && desc.length < 5) {
      setError(t('feedback.needDesc'));
      pushToast(t('feedback.needDesc'), 'warning');
      return;
    }
    setSubmitting(true);
    setError('');
    const result = await submitFeedback({
      category: form.category,
      description: desc.slice(0, 1500),
      busNo: form.busNo,
    });
    setSubmitting(false);
    setLastResult(result);
    setForm(EMPTY);
    pushToast(result.synced ? t('feedback.success') : t('feedback.offlineSaved'), result.synced ? 'success' : 'warning');
  }

  const catLabel = (value) => {
    const c = CATEGORIES.find((x) => x.value === value);
    return c ? t(c.key) : value;
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1>{t('feedback.title')}</h1>
        <p className="muted">{t('feedback.subtitle')}</p>
      </header>

      {lastResult && (
        <div className={`banner ${lastResult.synced ? 'green' : 'amber'}`}>
          <CheckCircle2 size={17} />
          <p className="small">{lastResult.synced ? t('feedback.success') : t('feedback.offlineSaved')}</p>
        </div>
      )}

      <section className="card form-card">
        <form className="form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="fb-cat">{t('feedback.category')}</label>
            <select
              id="fb-cat"
              className="input"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            >
              <option value="">{t('feedback.categoryPlaceholder')}</option>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{t(c.key)}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="fb-desc">{isOther ? t('feedback.descRequired') : t('feedback.desc')}</label>
            <textarea
              id="fb-desc"
              className="input textarea"
              rows={4}
              maxLength={1500}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder={t('feedback.descPlaceholder')}
            />
            <span className="tiny muted">{form.description.length}/1500</span>
          </div>

          <div className="field">
            <label htmlFor="fb-bus">{t('feedback.bus')}</label>
            <select
              id="fb-bus"
              className="input"
              value={form.busNo}
              onChange={(e) => setForm((f) => ({ ...f, busNo: e.target.value }))}
            >
              <option value="">{t('feedback.busNone')}</option>
              {sortedBuses.map((b) => (
                <option key={b.id} value={b.busNo}>
                  Bus {b.busNo} — {b.boarding}
                </option>
              ))}
            </select>
          </div>

          {error && <p className="form-error">{error}</p>}

          <button type="submit" className="btn primary" disabled={submitting}>
            {submitting ? t('common.loading') : t('feedback.submit')}
          </button>
        </form>
      </section>

      <section>
        <div className="section-head">
          <h2>{t('feedback.mine')}</h2>
        </div>
        {state.feedback.length === 0 ? (
          <div className="card empty-card">
            <MessageSquare size={22} />
            <p className="muted small">{t('feedback.empty')}</p>
          </div>
        ) : (
          <ul className="card-list">
            {state.feedback.map((f) => (
              <li key={f.id} className="card feedback-card">
                <div className="feedback-head">
                  <strong>{catLabel(f.category)}</strong>
                  <span className={`badge ${f.synced ? 'green' : 'amber'}`}>
                    {f.synced ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                    {f.synced ? t('feedback.saved') : t('feedback.pending')}
                  </span>
                </div>
                {f.description && <p className="small">{f.description}</p>}
                <div className="feedback-foot">
                  <span className="tiny muted">
                    {f.busNo ? `Bus ${f.busNo} · ` : ''}
                    {formatDateTime(f.createdAt, lang)}
                  </span>
                  <button
                    type="button"
                    className="btn danger-ghost sm"
                    onClick={() => {
                      removeFeedback(f.id);
                      pushToast(t('feedback.deleted'), 'info');
                    }}
                  >
                    <Trash2 size={14} /> {t('common.delete')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
