import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Icon, type IconName } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import './tab-more.css';

const lensSpring = { type: 'spring', stiffness: 520, damping: 40, mass: 0.9 } as const;

export type MoreItem<K extends string> = { key: K; label: string; icon: IconName };

/**
 * The phone tab bar's fifth tab, More (QA round 3, S14): every page of the role's menu that has no tab of its own, in a
 * sheet from the bottom, in the menu's order. The tab is lit while one of those pages is open. Picking a page goes there
 * and closes the sheet. The pages are the role's menu itself, so a page added to the menu is in More too.
 */
export function TabMore<K extends string>({ items, active, onGo, label = 'More' }: { items: MoreItem<K>[]; active: K; onGo: (k: K) => void; label?: string }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const on = items.some((n) => n.key === active);
  return (
    <li>
      <button type="button" className={`tab ${on ? 'is-active' : ''}`} aria-haspopup="dialog" aria-expanded={open} aria-current={on ? 'page' : undefined} onClick={() => setOpen(true)}>
        {on && <motion.span layoutId="tab-lens" className="tab__lens" transition={reduce ? { duration: 0 } : lensSpring} />}
        <span className="tab__icon">
          <Icon name="more" size={22} />
        </span>
        <span className="tab__label">
          {label}
          {on && <span className="vh">: {items.find((n) => n.key === active)?.label}</span>}
        </span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} center className="tmore" title={label} sub="Every other page in your menu">
        <nav aria-label="More pages">
          <ul className="tmore__list">
            {items.map((n) => {
              const cur = n.key === active;
              return (
                <li key={n.key}>
                  <button
                    type="button"
                    className={`tmore__item ${cur ? 'is-active' : ''}`}
                    aria-current={cur ? 'page' : undefined}
                    onClick={() => {
                      setOpen(false);
                      onGo(n.key);
                    }}
                  >
                    <span className="tmore__ic" aria-hidden="true">
                      <Icon name={n.icon} size={20} />
                    </span>
                    <span className="tmore__label">{n.label}</span>
                    <Icon name="arrowRight" size={16} className="tmore__go" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </Sheet>
    </li>
  );
}
