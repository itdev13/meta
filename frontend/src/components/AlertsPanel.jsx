import { useCallback, useEffect, useState } from 'react';
import { loc } from '../lib/api';
import { plural } from '../lib/format';
import { Banner, Button, LoadError, Modal, SectionCard, Skeleton, Toggle, useAction, useDiscardGuard } from './ui';
import { Icon } from './icons';
import { useLiveStatus } from '../lib/live';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Disconnect alerts — summary card on the Numbers tab + editor modal. */
export default function AlertsPanel({ locationId }) {
  const api = loc(locationId);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api.alerts());
      setError('');
    } catch (err) {
      setError(err.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationId]);

  useEffect(() => {
    load();
  }, [load]);

  // A number connecting or dropping changes what's shown here (e.g. whether WhatsApp alerts can be sent).
  useLiveStatus((evt) => {
    if (evt.locationId !== locationId) return;
    if (['connected', 'disconnected', 'logged_out', 'banned', 'replaced', 'paused'].includes(evt.status)) load();
  });

  if (error && !data) {
    return (
      <SectionCard title="Disconnect alerts" icon="bell" tone="warn">
        <div className="al-body">
          <LoadError
            retrying={retrying}
            onRetry={async () => {
              setRetrying(true);
              await load();
              setRetrying(false);
            }}
          >
            Couldn’t load alert settings: {error}
          </LoadError>
        </div>
      </SectionCard>
    );
  }
  if (!data) {
    return (
      <SectionCard title="Disconnect alerts" icon="bell" tone="warn">
        <div className="al-body">
          <Skeleton h={14} w="60%" />
        </div>
      </SectionCard>
    );
  }

  const { settings: s, agencyEmails, languages } = data;
  const recipients = s.emails.length + s.whatsappTo.length + (s.copyAgency ? agencyEmails : 0);
  const on = s.enabled && recipients > 0;
  const lang = languages?.find((l) => l.code === s.language)?.name || 'English';

  return (
    <>
      <SectionCard
        title="Disconnect alerts"
        sub="Get told the moment a number drops, so customer messages never go missing."
        icon="bell"
        tone={on ? 'brand' : 'warn'}
        actions={
          <>
            <span className={`al-state ${on ? 'on' : s.enabled ? 'idle' : 'off'}`}>
              <span className="al-dot" />
              {on ? 'On' : s.enabled ? 'No recipients' : 'Off'}
            </span>
            <Button size="sm" icon="settings" onClick={() => setEditing(true)}>
              {recipients ? 'Edit' : 'Set up'}
            </Button>
          </>
        }
      >
        <div className="al-body">
          {recipients === 0 ? (
            <button type="button" className="al-empty" onClick={() => setEditing(true)}>
              <span className="al-empty-ic">
                <Icon name="bell" size={18} />
              </span>
              <span>
                <b>Add who should hear about it</b>
                <span>An email or WhatsApp message when a number logs out, is restricted, or stays offline for {data.graceMinutes} minutes.</span>
              </span>
              <Icon name="chevron" size={16} />
            </button>
          ) : (
            <div className="al-summary">
              <div className="al-chips">
                {s.emails.map((e) => (
                  <span key={e} className="al-chip">
                    <Icon name="mail" size={13} />
                    {e}
                  </span>
                ))}
                {s.whatsappTo.map((p) => (
                  <span key={p} className="al-chip wa">
                    <Icon name="message" size={13} />
                    {p}
                  </span>
                ))}
                {s.copyAgency && agencyEmails > 0 && (
                  <span className="al-chip agency">
                    <Icon name="building" size={13} />
                    Agency · {plural(agencyEmails, 'address', 'addresses')}
                  </span>
                )}
              </div>
              <div className="al-meta">
                <span>
                  <Icon name="clock" size={13} /> Logouts alert at once · drops after {data.graceMinutes} min
                </span>
                <span>{s.notifyRecovery ? 'Tells you when it’s back' : 'No “back online” message'}</span>
                <span>{lang}</span>
              </div>
            </div>
          )}
          {!data.emailReady && s.emails.length > 0 && (
            <div className="al-warn">
              <Icon name="alert" size={14} /> Email alerts aren’t switched on for this app yet, so only WhatsApp alerts go out.
            </div>
          )}
        </div>
      </SectionCard>
      {editing && (
        <AlertsEditor
          data={data}
          api={api}
          onClose={() => setEditing(false)}
          onSaved={(d, keepOpen) => {
            if (d) setData(d);
            else load();
            if (!keepOpen) setEditing(false);
          }}
        />
      )}
    </>
  );
}

function AlertsEditor({ data, api, onClose, onSaved }) {
  const act = useAction();
  const [s, setS] = useState(() => ({ ...data.settings }));
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [drafts, setDrafts] = useState({}); // list → true while it holds typed text that isn't a chip yet
  const set = (k, v) => setS((x) => ({ ...x, [k]: v }));
  const setDraft = (k, v) => setDrafts((d) => (!!d[k] === v ? d : { ...d, [k]: v }));
  const hasDraft = Object.values(drafts).some(Boolean);
  const dirty = JSON.stringify(s) !== JSON.stringify(data.settings);
  const [requestClose, discardDialog] = useDiscardGuard(dirty || hasDraft, onClose);

  // Leaving a list (to click Save) adds what was typed; if it's still there, it was invalid and
  // the list is showing why — don't save or test without it.
  const save = async () => {
    if (hasDraft) return;
    setBusy(true);
    const r = await act(() => api.saveAlerts(s), 'Alert settings saved');
    setBusy(false);
    if (r !== undefined) onSaved(r);
  };

  const test = async () => {
    if (hasDraft) return;
    setTesting(true);
    setTestResult(null);
    let r = data;
    if (dirty) {
      // The test uses the saved settings, so save first — and say so, and keep the card behind in step.
      r = await act(() => api.saveAlerts(s), 'Alert settings saved');
      if (r !== undefined) {
        if (r?.settings) setS({ ...r.settings });
        onSaved(r, true);
      }
    }
    if (r !== undefined) r = await act(() => api.testAlert());
    setTesting(false);
    if (r !== undefined) setTestResult(r || {});
  };

  const sendFromNote =
    data.liveNumbers >= 2
      ? 'Sent from another of your connected numbers, never the one that dropped.'
      : 'Needs a second connected number to send from. With only one linked number, use email.';

  const sent = !!(testResult?.email || testResult?.whatsapp);

  return (
    <>
    <Modal
      title="Disconnect alerts"
      subtitle="Who hears about it when a WhatsApp number stops syncing."
      onClose={requestClose}
      footer={
        <>
          <Button variant="ghost" icon="send" loading={testing} onClick={test} disabled={busy || (!s.emails.length && !s.whatsappTo.length && !hasDraft)}>
            Send a test
          </Button>
          <div className="spacer" />
          <Button onClick={() => requestClose()}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={testing || (!dirty && !hasDraft)} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="al-editor">
        <div className="al-switch">
          <div>
            <div className="t">Send disconnect alerts</div>
            <div className="d">
              Logouts, restrictions and the number being opened on another device alert right away. A dropped connection alerts if it’s still down after {data.graceMinutes} minutes, with a reminder every {data.reminderHours} hours (up to 3).
            </div>
          </div>
          <Toggle on={s.enabled} onChange={(v) => set('enabled', v)} label="Send disconnect alerts" />
        </div>

        <fieldset className="al-fields" disabled={!s.enabled}>
          <ListEditor
            label="Email"
            icon="mail"
            placeholder="name@company.com"
            hint="Up to 10 addresses."
            max={10}
            value={s.emails}
            onChange={(v) => set('emails', v)}
            onDraft={(v) => setDraft('emails', v)}
            normalize={(v) => v.trim().toLowerCase()}
            validate={(v) => (EMAIL_RE.test(v) ? '' : 'That doesn’t look like an email address.')}
          />
          {!data.emailReady && (
            <Banner tone="warn" icon="alert" title="Email alerts aren’t switched on yet">
              Addresses are saved, but nothing is emailed until email sending is set up for this app.
            </Banner>
          )}

          <ListEditor
            label="WhatsApp"
            icon="message"
            placeholder="+1 512 555 0142"
            hint={sendFromNote}
            max={5}
            value={s.whatsappTo}
            onChange={(v) => set('whatsappTo', v)}
            onDraft={(v) => setDraft('whatsappTo', v)}
            normalize={(v) => {
              const d = v.replace(/[^\d]/g, '').replace(/^00/, ''); // 0044… → 44…
              return d ? `+${d}` : '';
            }}
            // "+0…" is a local number typed without its country code — it would go nowhere.
            validate={(v) => (v.length >= 9 && v.length <= 16 && !v.startsWith('+0') ? '' : 'Use the full number with the country code, e.g. +1 512 555 0142.')}
          />

          <div className="al-group">
            <div className="al-label">Language</div>
            <div className="al-langs" role="radiogroup" aria-label="Alert language">
              {(data.languages || []).map((l) => (
                <button
                  key={l.code}
                  type="button"
                  role="radio"
                  aria-checked={s.language === l.code}
                  className={`al-lang ${s.language === l.code ? 'on' : ''}`}
                  onClick={() => set('language', l.code)}
                >
                  {l.name}
                </button>
              ))}
            </div>
          </div>

          <div className="al-rows">
            <div className="setting-row">
              <div>
                <div className="t">Tell me when it’s back</div>
                <div className="d">A short “back online” message once the number reconnects.</div>
              </div>
              <Toggle on={s.notifyRecovery} onChange={(v) => set('notifyRecovery', v)} label="Tell me when it’s back" />
            </div>
            {data.agencyEmails > 0 && (
              <div className="setting-row">
                <div>
                  <div className="t">Copy the agency</div>
                  <div className="d">Your agency also gets these alerts ({plural(data.agencyEmails, 'address', 'addresses')}).</div>
                </div>
                <Toggle on={s.copyAgency} onChange={(v) => set('copyAgency', v)} label="Copy the agency" />
              </div>
            )}
          </div>
        </fieldset>

        {testResult && (
          <Banner tone={sent ? 'ok' : 'warn'} icon={sent ? 'check' : 'alert'} title={sent ? 'Test sent' : 'No test was sent'}>
            {[testResult.email ? `${plural(testResult.email, 'email')}` : '', testResult.whatsapp ? `${plural(testResult.whatsapp, 'WhatsApp message')}` : ''].filter(Boolean).join(' and ') || 'Nothing went out.'}
            {testResult.why ? ` ${testResult.why}` : ''}
          </Banner>
        )}
      </div>
    </Modal>
    {discardDialog}
    </>
  );
}

/** onDraft(bool) — optional; told whether the box holds typed text that hasn't been added yet. */
export function ListEditor({ label, icon, placeholder, hint, max, value, onChange, normalize, validate, onDraft }) {
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    onDraft?.(!!draft.trim());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);
  const add = () => {
    const v = normalize(draft);
    if (!v) return;
    const problem = validate(v);
    if (problem) return setErr(problem);
    if (value.includes(v)) return setDraft('');
    if (value.length >= max) return setErr(`Up to ${max}.`);
    onChange([...value, v]);
    setDraft('');
    setErr('');
    return undefined;
  };
  return (
    <div className="al-group">
      <div className="al-label">
        <Icon name={icon} size={14} /> {label}
        <span>
          {value.length}/{max}
        </span>
      </div>
      <div className={`al-list ${err ? 'bad' : ''}`}>
        {value.map((v) => (
          <span key={v} className="al-chip">
            {v}
            <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))}>
              <Icon name="x" size={12} />
            </button>
          </span>
        ))}
        <input
          value={draft}
          placeholder={value.length ? 'Add another…' : placeholder}
          aria-label={label}
          aria-invalid={err ? true : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            setErr('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              if (draft.trim()) {
                e.preventDefault();
                add();
              }
            } else if (e.key === 'Backspace' && !draft && value.length) {
              onChange(value.slice(0, -1));
            }
          }}
          onBlur={add}
        />
      </div>
      <div className={`al-hint ${err ? 'err' : ''}`}>{err || hint}</div>
    </div>
  );
}
