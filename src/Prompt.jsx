import React, { useEffect, useId, useRef, useState } from 'react';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Types suggestions into the empty pill one at a time: reveal left to right, hold, erase, next.
 * `items` must be a stable array of { name }.
 */
function useTypewriter(items, enabled) {
  const [frame, setFrame] = useState({ index: 0, count: 0 });

  useEffect(() => {
    if (!enabled || !items.length) return;
    let index = 0;
    let count = 0;
    let timer;
    const still = calm();

    const reveal = () => {
      const name = items[index].name;
      count = still ? name.length : count + 1;
      setFrame({ index, count });
      timer = count < name.length
        ? setTimeout(reveal, 42 + Math.random() * 46)
        : setTimeout(erase, still ? 2800 : 2500);
    };
    const erase = () => {
      count = still ? 0 : Math.max(0, count - 2);
      if (count > 0) {
        setFrame({ index, count });
        timer = setTimeout(erase, 16);
      } else {
        index = (index + 1) % items.length;
        setFrame({ index, count: 0 });
        timer = setTimeout(reveal, 380);
      }
    };

    setFrame({ index: 0, count: 0 });
    timer = setTimeout(reveal, 450);
    return () => clearTimeout(timer);
  }, [items, enabled]);

  return { item: enabled ? items[frame.index % items.length] : null, count: frame.count };
}

/**
 * The indigo pill. Empty: it types suggestions, and Return takes the one showing.
 * Typing: the best match completes inline as ghost text. Return takes it, Tab or → fills it in,
 * ↑ ↓ step through other matches. Return on an already chosen value calls onConfirm.
 * `local(query)` answers instantly; `remote(query, signal)` (optional) adds online results after.
 * `onType` fires on every keystroke, e.g. to halt a preview animation.
 */
export default function Prompt({
  label, suggestions, local, remote, onPick, onConfirm, onPreview, onType,
  initialText = '', autoFocus, emptyNote = 'nothing in Athens matches',
}) {
  const id = useId();
  const [text, setText] = useState(initialText);
  const [committed, setCommitted] = useState(initialText);
  const [remoteResults, setRemoteResults] = useState([]);
  const [pendingEnter, setPendingEnter] = useState(false);
  const [active, setActive] = useState(0);
  const [status, setStatus] = useState('idle');
  const preview = useRef(onPreview);
  preview.current = onPreview;

  useEffect(() => {
    setText(initialText);
    setCommitted(initialText);
  }, [initialText]);

  const writer = useTypewriter(suggestions, !text);
  useEffect(() => {
    if (writer.item) preview.current?.(writer.item);
  }, [writer.item]);

  const query = text.trim();
  const searching = Boolean(query) && text !== committed;

  useEffect(() => {
    setRemoteResults([]);
    setPendingEnter(false);
    if (!searching || !remote) {
      setStatus(searching ? 'done' : 'idle');
      return;
    }
    const controller = new AbortController();
    setStatus('loading');
    const timer = setTimeout(() => {
      remote(query, controller.signal)
        .then(found => {
          setRemoteResults(found);
          setStatus('done');
        })
        .catch(error => {
          if (error.name === 'AbortError') return;
          setStatus('error');
        });
    }, 160);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, searching, remote]);

  const results = searching ? mergeResults(query, local(query), remoteResults) : [];
  const match = results[Math.min(active, results.length - 1)] ?? null;

  // Return pressed while only the online search could answer: take its first result when it lands.
  useEffect(() => {
    if (pendingEnter && status !== 'loading') {
      setPendingEnter(false);
      if (match) commit(match);
    }
  });
  const completes = Boolean(match) && match.name.toLowerCase().startsWith(text.toLowerCase());
  let ghost = '';
  if (match) ghost = completes ? match.name.slice(text.length) : `   ${match.name}`;
  else if (searching && status === 'loading') ghost = '';
  else if (searching && status === 'done') ghost = `   ${emptyNote}`;
  else if (searching && status === 'error') ghost = '   search is offline';

  function commit(place) {
    setText(place.name);
    setCommitted(place.name);
    setRemoteResults([]);
    onPick(place);
  }

  function handleKeyDown(event) {
    const atEnd = event.currentTarget.selectionStart === text.length;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!text) {
        if (writer.item) commit(writer.item);
      } else if (searching) {
        if (match) commit(match);
        else if (status === 'loading') setPendingEnter(true);
      } else {
        onConfirm?.();
      }
    } else if ((event.key === 'Tab' || event.key === 'ArrowRight') && completes && atEnd && ghost) {
      event.preventDefault();
      setText(match.name);
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && results.length > 1) {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive(current => (current + step + results.length) % results.length);
    } else if (event.key === 'Escape') {
      setText(committed);
    }
  }

  return (
    <div className="prompt">
      <label className="sr-only" htmlFor={id}>{label}</label>
      <div className={`pill${text ? '' : ' is-empty'}`}>
        <div className="pill-mirror" aria-hidden="true">
          {text
            ? <><span className="mirror-text">{text}</span><span className={completes ? 'ghost' : 'ghost ghost-aside'}>{ghost}</span></>
            : writer.item && <><span>{writer.item.name.slice(0, writer.count)}</span><span className="caret" /></>}
        </div>
        <input
          id={id}
          type="text"
          autoComplete="off"
          spellCheck="false"
          autoFocus={autoFocus}
          value={text}
          placeholder={writer.item?.name}
          aria-describedby={`${id}-hint`}
          onChange={event => {
            onType?.();
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={handleKeyDown}
        />
        {status === 'loading' && <span className="pill-spinner" aria-hidden="true" />}
      </div>
      <span id={`${id}-hint`} className="sr-only" aria-live="polite">
        {match ? `Suggestion: ${match.name}. Press Return to choose.` : !text && writer.item ? 'Press Return to choose the suggestion shown.' : ''}
      </span>
    </div>
  );
}

// Instant matches first (names starting with the query before the rest), then online ones not already shown.
function mergeResults(query, local, remote) {
  const q = query.toLowerCase();
  const starts = place => (place.name.toLowerCase().startsWith(q) ? 0 : 1);
  const seen = new Set();
  return [...local.filter(place => place.name.toLowerCase().includes(q) || place.also?.toLowerCase().includes(q))
    .sort((a, b) => starts(a) - starts(b)), ...remote]
    .filter(place => !seen.has(place.name) && seen.add(place.name));
}
