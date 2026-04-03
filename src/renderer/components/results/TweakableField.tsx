import { useState, useRef, useEffect } from 'react';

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
    <div style={styles.wrapper}>
      <span style={styles.labelText}>{label}</span>
      <div style={styles.inputRow}>
        {children}
        {/* Info icon */}
        <div style={styles.iconContainer}>
          <button
            style={{
              ...styles.iconBtn,
              opacity: hasNote ? 1 : 0.2,
              color: hasNote ? '#4285f4' : '#666',
            }}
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
            <div style={styles.tooltip}>{note}</div>
          )}

          {/* Inline edit popover */}
          {popoverOpen && (
            <div style={styles.popover}>
              <textarea
                ref={textareaRef}
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onBlur={closeAndSave}
                onKeyDown={handleKeyDown}
                style={styles.textarea}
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

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    position: 'relative',
  },
  labelText: {
    fontSize: 11,
    fontWeight: 500,
    color: '#777',
  },
  inputRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
  },
  iconContainer: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
  },
  iconBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontSize: 14,
    padding: '0 2px',
    lineHeight: 1,
    transition: 'opacity 0.15s',
  },
  tooltip: {
    position: 'absolute',
    left: '50%',
    bottom: 'calc(100% + 6px)',
    transform: 'translateX(-50%)',
    background: '#333',
    color: '#fff',
    fontSize: 12,
    padding: '6px 10px',
    borderRadius: 4,
    whiteSpace: 'pre-wrap',
    maxWidth: 240,
    zIndex: 100,
    boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
    pointerEvents: 'none',
  },
  popover: {
    position: 'absolute',
    left: '50%',
    bottom: 'calc(100% + 6px)',
    transform: 'translateX(-50%)',
    background: '#fff',
    border: '1px solid #ccc',
    borderRadius: 6,
    padding: 8,
    zIndex: 200,
    boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
    minWidth: 220,
  },
  textarea: {
    width: '100%',
    fontSize: 12,
    padding: '6px 8px',
    border: '1px solid #ccc',
    borderRadius: 4,
    resize: 'vertical',
    outline: 'none',
    fontFamily: 'inherit',
    boxSizing: 'border-box' as const,
  },
};
