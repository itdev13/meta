import { useState } from 'react';
import { Banner, Button, PageHeader, Pill } from '../../components/ui';
import { Icon } from '../../components/icons';
import { plural } from '../../lib/format';

const PERKS = ['Two-way sync with Conversations', 'Workflow triggers & actions', 'Media, voice notes & documents', 'Replies from phone mirrored to CRM'];

function currentSummary(sub, access) {
  if (!sub?.required) return { tone: 'ok', icon: 'check', t: 'WhatsApp is included', d: 'No plan is needed for this account.' };
  if (sub.isTrial) return { tone: 'info', icon: 'clock', t: `Free trial · ${plural(sub.trialDaysLeft, 'day')} left`, d: 'Pick a plan below to keep your numbers connected after the trial.' };
  if (sub.status === 'active') {
    const limit = access.numberLimit ?? access.planNumberLimit;
    return { tone: 'ok', icon: 'check', t: `${sub.plan?.name || 'Active'} plan`, d: limit ? `Up to ${plural(limit, 'number')} on this account.` : 'Your plan is active.' };
  }
  if (sub.status === 'past_due') return { tone: 'err', icon: 'alert', t: 'Payment failed', d: 'Your numbers are paused and messages don’t sync until billing is fixed in your CRM.' };
  return { tone: 'warn', icon: 'card', t: 'No active plan', d: 'Your numbers are paused and messages don’t sync. Choose a plan to turn WhatsApp back on.' };
}

export default function PlansPanel({ sub, plans, access }) {
  const [opened, setOpened] = useState(false);
  const agencyCapped = access.agencyNumberLimit != null && access.agencyNumberLimit < access.planNumberLimit;
  const cur = currentSummary(sub, access);
  return (
    <>
      <PageHeader
        eyebrow="Billing"
        title="Plan"
        description="Billing runs through your CRM’s marketplace — changes apply instantly."
        actions={
          sub?.isTrial ? (
            <Pill tone="info" dot>
              Free trial · {sub.trialDaysLeft}d left
            </Pill>
          ) : null
        }
      />

      <div className={`lc-current tone-${cur.tone}`}>
        <span className="lc-current-ic">
          <Icon name={cur.icon} size={18} />
        </span>
        <div className="grow">
          <div className="lc-current-k">Current status</div>
          <div className="lc-current-t">{cur.t}</div>
          <div className="lc-current-d">{cur.d}</div>
        </div>
        <div className="lc-current-meta">
          <Icon name="lock" size={13} />
          Billed securely via the marketplace
        </div>
      </div>

      {agencyCapped && (
        <Banner tone="info" icon="building" title={`Your agency allows up to ${plural(access.agencyNumberLimit, 'number')}`}>
          Upgrading your plan won’t raise this — ask your agency if you need more.
        </Banner>
      )}
      {opened && (
        <Banner tone="info" icon="external" title="Finish choosing your plan in the new tab">
          When you’re done, come back and reload this page to see your new plan. If no tab opened, allow pop-ups for this page and try again.
        </Banner>
      )}
      <div className="plans lc-plans">
        {plans.map((p) => {
          const current = p.isCurrent && sub?.entitled;
          return (
            <div key={p.planId || p.name} className={`card plan lc-plan ${current ? 'current' : ''}`}>
              {current && (
                <span className="lc-plan-flag">
                  <Icon name="check" size={12} stroke={3} />
                  Current plan
                </span>
              )}
              <div className="lc-plan-name">{p.name}</div>
              <div className="price">
                ${p.priceUsd}
                <small> / month</small>
              </div>
              <div className="lc-plan-limit">
                <Icon name="phone" size={14} />
                {plural(p.numberLimit, 'WhatsApp number')}
              </div>
              <ul>
                {PERKS.map((x) => (
                  <li key={x}>
                    <Icon name="check" size={15} />
                    {x}
                  </li>
                ))}
              </ul>
              <div style={{ marginTop: 'auto' }}>
                {current ? (
                  <Button className="grow" style={{ width: '100%' }} disabled>
                    Your plan
                  </Button>
                ) : p.url ? (
                  // A real link: it still opens when the CRM frame blocks script-opened tabs.
                  <a className="btn btn-primary" style={{ width: '100%', textDecoration: 'none' }} href={p.url} target="_blank" rel="noopener noreferrer" onClick={() => setOpened(true)}>
                    <Icon name="external" size={16} />
                    {sub?.status === 'active' ? 'Switch plan' : 'Choose plan'}
                  </a>
                ) : (
                  <>
                    <Button variant="primary" style={{ width: '100%' }} icon="external" disabled>
                      {sub?.status === 'active' ? 'Switch plan' : 'Choose plan'}
                    </Button>
                    <div className="muted" style={{ marginTop: 6, fontSize: 12, textAlign: 'center' }}>
                      This plan can’t be selected here right now.
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
