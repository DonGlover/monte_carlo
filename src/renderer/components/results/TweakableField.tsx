import { useState, useRef, useEffect } from 'react';
import './TweakableField.css';

interface TweakableFieldProps {
  note: string | null;
  onNoteChange: (note: string | null) => void;
  label: string;
  children: React.ReactNode; // the actual input control
}

/**
 * Wraps any input control with an info icon for attaching hover notes.
 * - Note null/empty → icon at ~20% opacity
 * - Note exists → icon fully visible; hover shows the note as a tooltip
 * - Click icon → inline popover with textarea to edit the note; saves on blur or Enter
 */
export function TweakableField({ note, onNoteChange, label, children }: TweakableFieldProps) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [draft, setDraft] = useState<string>('');
  const [hovered, setHovered] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const hasNote = note !== null && note.trim() !== '';

  function openPopover() {
    setDraft(note ?? '');
    setPopoverOpen(true);
  }

  function closeAndSave() {
    const trimmed = draft.trim() || null;
    onNoteChange(trimmed);
    setPopoverOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      closeAndSave();
    }
    if (e.key === 'Escape') {
      setPopoverOpen(false);
    }
  }

  // Focus textarea when popover opens
  useEffect(() => {
    if (popoverOpen) {
      setTimeout(() => textareaRef.current?.focus(), 0);
    }
  }, [popoverOpen]);

  return (
    <div className="tweakable-field">
      <span className="tweakable-field__label">{label}</span>
      <div className="tweakable-field__input-row">
        {children}
        {/* Info icon */}
        <div className="tweakable-field__icon-container">
          <button
            className={`tweakable-field__icon-btn${hasNote ? ' tweakable-field__icon-btn--has-note' : ''}`}
            onClick={openPopover}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            title={hasNote ? note! : 'Add note'}
            aria-label={`Note for ${label}`}
          >
            ℹ
          </button>

          {/* Hover tooltip (when note exists and popover closed) */}
          {hasNote && hovered && !popoverOpen && (
            <div className="tweakable-field__tooltip">{note}</div>
          )}

          {/* Inline edit popover */}
          {popoverOpen && (
            <div className="tweakable-field__popover">
              <textarea
                ref={textareaRef}
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onBlur={closeAndSave}
                onKeyDown={handleKeyDown}
                className="tweakable-field__textarea"
                placeholder="Add a justification note…"
                rows={3}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
