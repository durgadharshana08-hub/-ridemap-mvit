import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import { formatDateTime } from '../lib/format.js';

export default function ConnectionChip() {
  const { t, lang } = useApp();
  const { connection, snapshotAt, retry } = useLive();
  return (
    <div className={`conn-chip ${connection}`}>
      <span className="conn-dot" />
      <span className="conn-text">
        {t(`conn.${connection}`)}
        {snapshotAt ? ` · ${t('status.lastUpdated')}: ${formatDateTime(snapshotAt, lang)}` : ''}
      </span>
      {connection !== 'live' && (
        <button type="button" className="conn-retry" onClick={retry}>
          <RefreshCw size={13} /> {t('common.retry')}
        </button>
      )}
    </div>
  );
}
