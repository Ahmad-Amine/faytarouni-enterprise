import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { adminWhatsAppService } from '../../services/adminService';
import { whatsappTemplateService } from '../../services/resourceService';
import { Spinner, ErrorBanner } from '../../components/Feedback';
import { templatePlaceholders } from '../../utils/whatsapp';

const PAGE_SIZE = 50;
const AUTO_FILLED_VARS = ['name', 'businessName'];
const ATTACHMENT_TYPES = 'image/jpeg,image/png,audio/aac,audio/mp4,audio/mpeg,audio/amr,audio/ogg,video/mp4,video/3gpp,application/pdf,text/plain,.doc,.docx,.xls,.xlsx,.ppt,.pptx';
const WINDOW_HOURS = 24;
const AVATAR_TONES = 6;

const sameDay = (a, b) => a.toDateString() === b.toDateString();

function initials(name = '') {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '#';
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
}

function avatarTone(seed = '') {
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % AVATAR_TONES;
}

function Avatar({ name, seed, size = 'md' }) {
  return <span className={`wx-avatar wx-avatar-${size} wx-tone-${avatarTone(seed || name)}`} aria-hidden="true">{initials(name)}</span>;
}

// Today shows the time, this week the weekday, older the date.
function listStamp(value, lang) {
  if (!value) return '';
  const date = new Date(value);
  const now = new Date();
  if (sameDay(date, now)) return date.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
  if (now - date < 6 * 24 * 3600 * 1000) return date.toLocaleDateString(lang, { weekday: 'short' });
  return date.toLocaleDateString(lang, { day: 'numeric', month: 'short' });
}

function dayLabel(date, t, lang) {
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, now)) return t('whatsapp.today');
  if (sameDay(date, yesterday)) return t('whatsapp.yesterday');
  return date.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

function hoursLeft(conversation) {
  if (!conversation.windowOpen || !conversation.lastInboundAt) return 0;
  const elapsed = (Date.now() - new Date(conversation.lastInboundAt).getTime()) / 3600000;
  return Math.max(1, Math.ceil(WINDOW_HOURS - elapsed));
}

function ConversationList({ selectedId, onSelect }) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'whatsapp', 'conversations', search],
    queryFn: () => adminWhatsAppService.conversations({ limit: 50, ...(search ? { search } : {}) }),
    refetchInterval: 30000,
  });
  const conversations = (data?.data || []).filter((c) => c.lastMessageAt || c._id === selectedId);
  const unreadTotal = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

  return (
    <aside className="wx-list" aria-label={t('whatsapp.chats')}>
      <div className="wx-list-head">
        <h2>{t('whatsapp.chats')}</h2>
        {unreadTotal > 0 && <span className="wx-count">{unreadTotal}</span>}
      </div>
      <div className="wx-search">
        <span aria-hidden="true">⌕</span>
        <input
          type="search"
          placeholder={t('whatsapp.searchPlaceholder')}
          aria-label={t('whatsapp.searchPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="wx-list-items">
        {isLoading && <Spinner />}
        {!isLoading && conversations.length === 0 && <p className="wx-list-empty">{t('whatsapp.noConversations')}</p>}
        {conversations.map((c) => {
          const preview = c.lastMessagePreview || (c.lastMessageType !== 'text' ? t(`whatsapp.type.${c.lastMessageType}`, t('whatsapp.type.other')) : '');
          const unread = c.unreadCount > 0;
          return (
            <button
              type="button"
              key={c._id}
              className={`wx-chat${c._id === selectedId ? ' active' : ''}${unread ? ' unread' : ''}`}
              onClick={() => onSelect(c._id)}
              aria-current={c._id === selectedId ? 'true' : undefined}
            >
              <Avatar name={c.displayName} seed={c.waId} />
              <span className="wx-chat-body">
                <span className="wx-chat-top">
                  <span className="wx-chat-name">{c.displayName}</span>
                  <span className="wx-chat-time">{listStamp(c.lastMessageAt, i18n.language)}</span>
                </span>
                <span className="wx-chat-bottom">
                  <span className="wx-chat-preview">{c.optedOut ? `⦸ ${t('whatsapp.optedOutShort')}` : preview}</span>
                  {unread && <span className="wx-count">{c.unreadCount}</span>}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

function MessageMedia({ message }) {
  const { t } = useTranslation();
  const url = adminWhatsAppService.mediaUrl(message._id);
  if (!message.media?.id) {
    return message.text ? null : <em className="wx-placeholder">{t(`whatsapp.type.${message.type}`, t('whatsapp.type.other'))}</em>;
  }
  if (message.type === 'image' || message.type === 'sticker') {
    return <a href={url} target="_blank" rel="noreferrer"><img className="wx-media" src={url} alt={t('whatsapp.type.image')} loading="lazy" /></a>;
  }
  if (message.type === 'video') return <video className="wx-media" src={url} controls preload="none" />;
  if (message.type === 'audio') return <audio className="wx-audio" src={url} controls preload="none" />;
  return (
    <a href={url} className="wx-file">
      <span aria-hidden="true">📄</span>
      <span>{message.media.filename || t('whatsapp.type.document')}</span>
    </a>
  );
}

function StatusTicks({ status }) {
  const { t } = useTranslation();
  const label = t(`whatsapp.status.${status}`);
  if (status === 'failed') return <span className="wx-ticks failed" title={label} aria-label={label}>!</span>;
  if (status === 'queued') return <span className="wx-ticks" title={label} aria-label={label}>◷</span>;
  return (
    <span className={`wx-ticks${status === 'read' ? ' read' : ''}`} title={label} aria-label={label}>
      {status === 'sent' ? '✓' : '✓✓'}
    </span>
  );
}

function MessageBubble({ message, first, lang }) {
  const { t } = useTranslation();
  const outbound = message.direction === 'outbound';
  const tags = [
    message.broadcast && t('whatsapp.broadcastTag'),
    message.event && t('whatsapp.automaticTag'),
    message.fromPhone && t('whatsapp.phoneTag'),
    message.type === 'template' && !message.event && !message.broadcast && t('whatsapp.templateTag'),
  ].filter(Boolean);

  return (
    <div className={`wx-row ${outbound ? 'out' : 'in'}${first ? ' first' : ''}`}>
      <div className={`wx-bubble${message.status === 'failed' ? ' failed' : ''}`}>
        {tags.length > 0 && <span className="wx-tags">{tags.map((tag) => <span key={tag} className="wx-tag">{tag}</span>)}</span>}
        <MessageMedia message={message} />
        {message.text && <p className="wx-text">{message.text}</p>}
        {message.status === 'failed' && <p className="wx-error">{message.errorMessage || t('whatsapp.sendFailed')}</p>}
        <span className="wx-meta">
          {outbound && message.sentBy?.name && <span className="wx-sender">{message.sentBy.name}</span>}
          <time dateTime={message.messageAt}>{new Date(message.messageAt).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}</time>
          {outbound && <StatusTicks status={message.status} />}
        </span>
      </div>
    </div>
  );
}

function TemplatePicker({ conversationId, onSent, onClose }) {
  const { t } = useTranslation();
  const [templateId, setTemplateId] = useState('');
  const [vars, setVars] = useState({});
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'whatsapp-templates', 'approved'],
    queryFn: () => whatsappTemplateService.list({ limit: 100 }),
  });
  const templates = (data?.data || []).filter((template) => template.metaName);
  const selected = templates.find((template) => template._id === templateId);
  const manualVars = selected ? templatePlaceholders(selected.body).filter((name) => !AUTO_FILLED_VARS.includes(name)) : [];

  const mutation = useMutation({
    mutationFn: () => adminWhatsAppService.sendTemplate(conversationId, { templateId, vars }),
    onSuccess: () => {
      setTemplateId('');
      setVars({});
      onSent();
    },
  });

  return (
    <div className="wx-templates">
      <div className="wx-templates-head">
        <strong>{t('whatsapp.templates')}</strong>
        {onClose && <button type="button" className="wx-icon-btn" onClick={onClose} aria-label={t('whatsapp.close')}>×</button>}
      </div>
      {isLoading && <Spinner />}
      {!isLoading && templates.length === 0 && <p className="wa-hint">{t('whatsapp.noApprovedTemplates')}</p>}
      {templates.length > 0 && (
        <>
          <ErrorBanner message={mutation.error?.message} />
          <select className="select" value={templateId} onChange={(e) => { setTemplateId(e.target.value); setVars({}); }}>
            <option value="">{t('whatsapp.chooseTemplate')}</option>
            {templates.map((template) => <option key={template._id} value={template._id}>{template.name}</option>)}
          </select>
          {selected && <p className="wx-template-preview">{selected.body}</p>}
          {manualVars.map((name) => (
            <input
              key={name}
              className="input"
              placeholder={name}
              value={vars[name] || ''}
              onChange={(e) => setVars({ ...vars, [name]: e.target.value })}
            />
          ))}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!selected || mutation.isPending || manualVars.some((name) => !vars[name]?.trim())}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? t('whatsapp.sending') : t('whatsapp.sendTemplate')}
          </button>
        </>
      )}
    </div>
  );
}

function Composer({ conversation, onSent }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const fileInput = useRef(null);
  const textArea = useRef(null);

  const mutation = useMutation({
    mutationFn: () => (
      file
        ? adminWhatsAppService.sendMedia(conversation._id, file, text.trim())
        : adminWhatsAppService.sendText(conversation._id, text.trim())
    ),
    onSuccess: () => {
      setText('');
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
      onSent();
    },
  });

  // The text box grows with its content, up to about six lines.
  useEffect(() => {
    const el = textArea.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [text]);

  const submit = (e) => {
    e.preventDefault();
    if ((file || text.trim()) && !mutation.isPending) mutation.mutate();
  };

  if (conversation.optedOut) {
    return <div className="wx-composer"><p className="wx-banner warn">{t('whatsapp.optedOut')}</p></div>;
  }
  if (!conversation.windowOpen) {
    return (
      <div className="wx-composer">
        <p className="wx-banner">{t('whatsapp.windowClosed')}</p>
        <TemplatePicker conversationId={conversation._id} onSent={onSent} />
      </div>
    );
  }

  return (
    <div className="wx-composer">
      <ErrorBanner message={mutation.error?.message} />
      {showTemplates && <TemplatePicker conversationId={conversation._id} onSent={() => { setShowTemplates(false); onSent(); }} onClose={() => setShowTemplates(false)} />}
      {file && (
        <div className="wx-attachment">
          <span aria-hidden="true">📎</span>
          <span className="wx-attachment-name">{file.name}</span>
          <button type="button" className="wx-icon-btn" aria-label={t('whatsapp.removeFile')} onClick={() => { setFile(null); fileInput.current.value = ''; }}>×</button>
        </div>
      )}
      <form className="wx-input-bar" onSubmit={submit}>
        <input ref={fileInput} type="file" hidden accept={ATTACHMENT_TYPES} onChange={(e) => setFile(e.target.files[0] || null)} />
        <button type="button" className="wx-icon-btn" title={t('whatsapp.attach')} aria-label={t('whatsapp.attach')} onClick={() => fileInput.current.click()}>📎</button>
        <button type="button" className={`wx-icon-btn${showTemplates ? ' on' : ''}`} title={t('whatsapp.templates')} aria-label={t('whatsapp.templates')} onClick={() => setShowTemplates((open) => !open)}>☰</button>
        <textarea
          ref={textArea}
          rows={1}
          maxLength={file ? 1024 : 4096}
          placeholder={file ? t('whatsapp.captionPlaceholder') : t('whatsapp.messagePlaceholder')}
          aria-label={t('whatsapp.messagePlaceholder')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) submit(e); }}
        />
        <button type="submit" className="wx-send" aria-label={t('whatsapp.send')} disabled={mutation.isPending || (!file && !text.trim())}>
          {mutation.isPending ? '…' : '➤'}
        </button>
      </form>
      <p className="wx-composer-hint">{t('whatsapp.enterToSend')}</p>
    </div>
  );
}

function Thread({ conversationId, onBack }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const bottomRef = useRef(null);

  const { data: conversation, isError, error } = useQuery({
    queryKey: ['admin', 'whatsapp', 'conversation', conversationId],
    queryFn: () => adminWhatsAppService.conversation(conversationId),
    refetchInterval: 30000,
  });
  const { data: messagesData, isLoading } = useQuery({
    queryKey: ['admin', 'whatsapp', 'messages', conversationId, limit],
    queryFn: () => adminWhatsAppService.messages(conversationId, { limit }),
    refetchInterval: 30000,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'whatsapp'] });
  const messages = [...(messagesData?.data || [])].reverse();
  const newestId = messages[messages.length - 1]?._id;
  const unreadCount = conversation?.unreadCount || 0;

  useEffect(() => {
    if (unreadCount > 0) adminWhatsAppService.markRead(conversationId).then(refresh).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, unreadCount]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'nearest' });
  }, [newestId]);

  if (isError) return <section className="wx-thread"><ErrorBanner message={error.message} /></section>;
  if (!conversation) return <section className="wx-thread"><Spinner /></section>;

  let status;
  if (conversation.optedOut) status = { tone: 'warn', label: t('whatsapp.optedOutShort') };
  else if (conversation.windowOpen) status = { tone: 'ok', label: t('whatsapp.windowOpenFor', { hours: hoursLeft(conversation) }) };
  else status = { tone: 'muted', label: t('whatsapp.templatesOnly') };

  return (
    <section className="wx-thread" aria-label={conversation.displayName}>
      <header className="wx-thread-head">
        <button type="button" className="wx-icon-btn wx-back" onClick={onBack} aria-label={t('whatsapp.back')}>←</button>
        <Avatar name={conversation.displayName} seed={conversation.waId} size="lg" />
        <div className="wx-thread-title">
          <strong>{conversation.displayName}</strong>
          <span dir="ltr">+{conversation.waId}</span>
        </div>
        <span className={`wx-status ${status.tone}`}>{status.label}</span>
        <Link className="btn btn-outline btn-sm wx-head-action" to={`/admin/appointments?search=${encodeURIComponent(`+${conversation.waId}`)}`}>
          {t('whatsapp.viewBookings')}
        </Link>
      </header>

      <div className="wx-messages">
        {(messagesData?.meta?.total || 0) > limit && (
          <button type="button" className="wx-load-older" onClick={() => setLimit((value) => Math.min(value + PAGE_SIZE, 200))} disabled={limit >= 200}>
            {t('whatsapp.loadOlder')}
          </button>
        )}
        {isLoading && <Spinner />}
        {!isLoading && messages.length === 0 && <p className="wx-day"><span>{t('whatsapp.noMessages')}</span></p>}
        {messages.map((message, index) => {
          const previous = messages[index - 1];
          const at = new Date(message.messageAt);
          const newDay = !previous || !sameDay(at, new Date(previous.messageAt));
          const first = newDay || previous.direction !== message.direction;
          return (
            <Fragment key={message._id}>
              {newDay && <p className="wx-day"><span>{dayLabel(at, t, i18n.language)}</span></p>}
              <MessageBubble message={message} first={first} lang={i18n.language} />
            </Fragment>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <Composer key={conversationId} conversation={conversation} onSent={refresh} />
    </section>
  );
}

export default function WhatsAppInbox() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('c');
  const { data: status } = useQuery({
    queryKey: ['admin', 'whatsapp', 'status'],
    queryFn: adminWhatsAppService.status,
  });

  return (
    <div>
      <div className="page-head"><h1>{t('whatsapp.inboxTitle')}</h1></div>
      {status?.connected === false && <p className="wa-notice">{t('whatsapp.notConnected')}</p>}
      <div className={`wx-inbox${selectedId ? ' has-selection' : ''}`}>
        <ConversationList selectedId={selectedId} onSelect={(id) => setParams({ c: id })} />
        {selectedId ? (
          <Thread key={selectedId} conversationId={selectedId} onBack={() => setParams({})} />
        ) : (
          <section className="wx-thread wx-thread-empty">
            <span className="wx-empty-icon" aria-hidden="true">💬</span>
            <p>{t('whatsapp.selectConversation')}</p>
          </section>
        )}
      </div>
    </div>
  );
}
