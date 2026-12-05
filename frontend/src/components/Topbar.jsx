import { useEffect, useRef } from 'react';
import { Icon, WaGlyph } from './icons';
import { tabKeyNav } from './ui';

export const APP_NAME = 'Greenline';

export default function Topbar({ crumb, tabs, tab, onTab, right }) {
  const nav = useRef(null);

  // On narrow screens the tab row scrolls sideways: keep the current tab in view.
  useEffect(() => {
    const row = nav.current;
    const el = row?.querySelector('.tab.active');
    if (!row || !el) return;
    const pad = 24;
    if (el.offsetLeft < row.scrollLeft + pad) row.scrollLeft = Math.max(0, el.offsetLeft - pad);
    else if (el.offsetLeft + el.offsetWidth > row.scrollLeft + row.clientWidth - pad) row.scrollLeft = el.offsetLeft + el.offsetWidth - row.clientWidth + pad;
  }, [tab]);

  return (
    <header className={`topbar ${tabs && tabs.length > 4 ? 'tb-many' : ''}`}>
      <div className="tb-brand">
        <div className="brandmark">
          <WaGlyph size={19} />
        </div>
        <div className="tb-word">
          <span className="title">{APP_NAME}</span>
          {crumb && <span className="crumb">{crumb}</span>}
        </div>
      </div>
      {tabs && (
        <div className="tb-tabs-wrap">
          <nav
            ref={nav}
            className="tabs"
            aria-label="Sections"
            onKeyDown={(e) =>
              tabKeyNav(
                e,
                tabs.map((t) => t.value),
                tab,
                onTab,
                '.tab',
              )
            }
          >
            {tabs.map((t) => (
              <button
                key={t.value}
                type="button"
                className={`tab ${tab === t.value ? 'active' : ''}`}
                aria-current={tab === t.value ? 'page' : undefined}
                onClick={() => onTab(t.value)}
              >
                {t.icon && <Icon name={t.icon} size={15} />}
                {t.label}
                {t.count ? (
                  <span className="count" aria-label={`${t.count} need attention`}>
                    {t.count}
                  </span>
                ) : null}
              </button>
            ))}
          </nav>
        </div>
      )}
      <div className="spacer" />
      {right && <div className="tb-right">{right}</div>}
    </header>
  );
}
