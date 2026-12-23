import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

const GAP = 6;
const MAX_HEIGHT = 300;

/**
 * Dropdown used across the app. The menu is a popover in the browser's top
 * layer, so dialogs and scrolling cards never clip it.
 */
export default function Select({
  value,
  onChange,
  options = [],
  label,
  placeholder = 'Select an option',
  emptyText = 'No options available',
  searchable = options.length > 8,
  allowCustom = false,
  disabled = false,
  className = '',
}) {
  const id = useId();
  const trigger = useRef(null);
  const menu = useRef(null);
  const search = useRef(null);
  const typed = useRef({ text: '', at: 0 });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const items = useMemo(() => options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)), [options]);
  const selected = items.find((o) => o.value === value) || (allowCustom && value ? { value, label: value } : null);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    const matches = items.filter((o) => `${o.label} ${o.hint || ''}`.toLowerCase().includes(q));
    if (allowCustom && !matches.some((o) => o.label.toLowerCase() === q)) {
      matches.push({ value: query.trim(), label: `Use "${query.trim()}"` });
    }
    return matches;
  }, [items, query, allowCustom]);

  const place = () => {
    const box = trigger.current.getBoundingClientRect();
    const el = menu.current;
    const below = window.innerHeight - box.bottom - GAP * 2;
    const above = box.top - GAP * 2;
    const up = below < 220 && above > below;
    el.style.width = `${box.width}px`;
    el.style.maxHeight = `${Math.min(MAX_HEIGHT, up ? above : below)}px`;
    el.style.left = `${box.left}px`;
    el.style.top = up ? 'auto' : `${box.bottom + GAP}px`;
    el.style.bottom = up ? `${window.innerHeight - box.top + GAP}px` : 'auto';
    el.dataset.side = up ? 'top' : 'bottom';
  };

  const show = () => {
    if (disabled) return;
    setQuery('');
    setActive(Math.max(0, items.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const hide = (refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };
  const choose = (option) => {
    if (!option) return;
    onChange(option.value);
    hide();
  };

  useLayoutEffect(() => {
    if (!open) return undefined;
    const el = menu.current;
    place();
    el.showPopover?.();
    search.current?.focus({ preventScroll: true });
    const onScroll = (e) => {
      if (!el.contains(e.target)) place();
    };
    const onDown = (e) => {
      if (!el.contains(e.target) && !trigger.current.contains(e.target)) hide(false);
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', place);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', place);
      document.removeEventListener('pointerdown', onDown, true);
      if (el.matches(':popover-open')) el.hidePopover();
    };
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active, id]);

  const onKeyDown = (e) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    const last = visible.length - 1;
    const moves = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last };
    if (e.key in moves && !(searchable && ['Home', 'End'].includes(e.key))) {
      e.preventDefault();
      setActive(moves[e.key]);
    } else if (e.key === 'Enter' || (e.key === ' ' && !searchable)) {
      e.preventDefault();
      choose(visible[active]);
    } else if (e.key === 'Escape') {
      // Close only the menu, not the dialog around it.
      e.preventDefault();
      e.stopPropagation();
      hide();
    } else if (e.key === 'Tab') {
      hide(false);
    } else if (!searchable && e.key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + e.key.toLowerCase(), at: now };
      const hit = visible.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (hit >= 0) setActive(hit);
    }
  };

  return (
    <div className={`ui-select ${className}`} onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        className="mcss-input ui-select-trigger"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && !searchable ? `${id}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? hide() : show())}
      >
        <span className={selected ? 'ui-select-value' : 'ui-select-value placeholder-text'}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown size={17} aria-hidden="true" />
      </button>
      <div ref={menu} popover="manual" className="ui-select-menu">
        {searchable && (
          <div className="ui-select-search">
            <Search size={15} aria-hidden="true" />
            <input
              ref={search}
              type="text"
              value={query}
              placeholder={allowCustom ? 'Search or type your own' : 'Search'}
              aria-label={`Search ${label || 'options'}`}
              aria-controls={`${id}-list`}
              aria-activedescendant={`${id}-${active}`}
              autoComplete="off"
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
            />
          </div>
        )}
        <div id={`${id}-list`} role="listbox" aria-label={label} className="ui-select-list">
          {visible.length === 0 && (
            <div className="ui-select-empty">{query ? 'No matches found' : emptyText}</div>
          )}
          {visible.map((o, i) => (
            <div
              key={o.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.value === value}
              className={`ui-select-option ${i === active ? 'active' : ''}`}
              onPointerMove={() => i !== active && setActive(i)}
              onClick={() => choose(o)}
            >
              <span>
                {o.label}
                {o.hint && <small>{o.hint}</small>}
              </span>
              {o.value === value && <Check size={16} aria-hidden="true" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
