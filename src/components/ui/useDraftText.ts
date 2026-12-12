import { useState } from 'react';

/**
 * Raw text for a controlled browser input whose parent only accepts complete values.
 * While the user is mid-edit the browser reports '' (or a partial value); that text is kept
 * locally so React doesn't restore the old value, and only valid text is passed up.
 * The draft re-syncs whenever the parent's value changes.
 */
export function useDraftText(
  value: string,
  isValid: (text: string) => boolean,
  onChange: (text: string) => void,
) {
  const initial = isValid(value) ? value : '';
  const [draft, setDraft] = useState(initial);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(initial);
  }
  const onText = (text: string) => {
    setDraft(text);
    if (isValid(text)) onChange(text);
  };
  return [draft, onText] as const;
}
