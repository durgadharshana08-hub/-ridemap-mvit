import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, X, Send } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useLive } from '../lib/live.jsx';
import { buildChatReply } from '../lib/chatbot.js';

const QUICK_KEYS = [
  'chat.q.whereIsMyBus',
  'chat.q.isAvailable',
  'chat.q.alternatives',
  'chat.q.covers',
  'chat.q.arrival',
  'chat.q.events',
  'chat.q.crowded',
  'chat.q.geofences',
];

let seq = 0;
const nextId = () => `m${++seq}`;

export default function Chatbot() {
  const app = useApp();
  const { t, state, location, lang } = app;
  const live = useLive();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (messages.length === 0) {
      setMessages([{ id: nextId(), role: 'bot', text: t('chat.greeting') }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => {
        if (inputRef.current) inputRef.current.focus();
      }, 150);
    }
  }, [open]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, open]);

  function send(text) {
    const q = String(text || '').trim();
    if (!q) return;
    const reply = buildChatReply(q, {
      t,
      lang,
      buses: live.buses,
      connection: live.connection,
      snapshotAt: live.snapshotAt,
      state,
      location,
      now: Date.now(),
    });
    setMessages((prev) => [
      ...prev,
      { id: nextId(), role: 'user', text: q },
      { id: nextId(), role: 'bot', text: reply },
    ]);
    setInput('');
  }

  return (
    <>
      {open && (
        <section className="chat-panel" role="dialog" aria-label={t('chat.title')}>
          <header className="chat-head">
            <div className="chat-head-text">
              <strong>{t('chat.title')}</strong>
              <span>{t('chat.subtitle')}</span>
            </div>
            <button type="button" className="icon-btn light" aria-label={t('common.close')} onClick={() => setOpen(false)}>
              <X size={20} />
            </button>
          </header>
          <div className="chat-messages" ref={listRef}>
            {messages.map((m) => (
              <div key={m.id} className={`chat-msg ${m.role}`}>
                {m.text}
              </div>
            ))}
          </div>
          <div className="chat-quick">
            {QUICK_KEYS.map((k) => (
              <button key={k} type="button" className="chip" onClick={() => send(t(k))}>
                {t(k)}
              </button>
            ))}
          </div>
          <form
            className="chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('chat.placeholder')}
              maxLength={200}
              aria-label={t('chat.placeholder')}
            />
            <button type="submit" className="btn primary sm" aria-label={t('chat.send')} disabled={!input.trim()}>
              <Send size={18} />
            </button>
          </form>
        </section>
      )}
      <button
        type="button"
        className={`fab-chat ${open ? 'open' : ''}`}
        aria-label={open ? t('common.close') : t('chat.title')}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <X size={26} /> : <MessageCircle size={26} />}
      </button>
    </>
  );
}
