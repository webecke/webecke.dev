/**
 * A modal dialog, on the browser's own <dialog> with showModal(): it keeps focus inside,
 * makes the page behind inert, closes on Escape, and gives focus back to whatever opened
 * it. It starts focused on itself. On top of that: a bottom sheet on phones and a centered card from `sm` up, closing
 * on a tap outside, and no scrolling of the page behind (styles.css).
 *
 * Controlled: the caller owns `open` and gets `onClose` for Escape, a tap outside and the
 * close button. This needs JavaScript (apps).
 *
 *   const [open, setOpen] = useState(false);
 *   <Dialog open={open} onClose={() => setOpen(false)} title="Rename">…</Dialog>
 *
 * Or, on pages that send no JavaScript (account.webecke.dev), give it an `id` and no
 * `open`: buttons with `dialogCommand(id, 'show-modal')` open it and
 * `dialogCommand(id, 'close')` close it, by the browser alone (HTML invoker commands).
 * Escape and the close button close it too, and a tap outside where the browser
 * supports `closedby`.
 *
 *   <Button {...dialogCommand('rename', 'show-modal')}>Rename</Button>
 *   <Dialog id="rename" title="Rename"><form method="post">…</form></Dialog>
 */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from './components';

interface DialogContent {
  /** The heading; also the dialog's name for screen readers. */
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons along the bottom, e.g. Cancel and Save. */
  footer?: ReactNode;
  className?: string;
}

/** Opened and closed from React state. */
interface ControlledDialogProps extends DialogContent {
  open: boolean;
  /** Escape, a tap outside, or the close button. Set `open` to false here. */
  onClose: () => void;
  id?: string;
}

/** Opened and closed by the browser, with no JavaScript: see dialogCommand(). */
interface CommandDialogProps extends DialogContent {
  id: string;
  open?: undefined;
  onClose?: undefined;
}

export type DialogProps = ControlledDialogProps | CommandDialogProps;

/**
 * Attributes for a button that opens ('show-modal') or closes ('close') the Dialog with
 * this id, with no JavaScript (HTML invoker commands).
 */
export function dialogCommand(id: string, command: 'show-modal' | 'close'): { type: 'button'; command: string; commandfor: string } {
  return { type: 'button', command, commandfor: id };
}

/**
 * The parts of <dialog> used here. Account typechecks this package without the browser's
 * DOM types (its pages render on the server), where HTMLDialogElement is an empty stub.
 */
interface DialogNode {
  readonly open: boolean;
  scrollTop: number;
  showModal(): void;
  close(): void;
  focus(): void;
  addEventListener(type: 'close', listener: () => void): void;
  removeEventListener(type: 'close', listener: () => void): void;
}
const node = (el: HTMLDialogElement | null) => el as unknown as DialogNode | null;

const closeIcon = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

export function Dialog(props: DialogProps) {
  const { open, title, description, children, footer, className } = props;
  const onClose = props.onClose ?? (() => {});
  // No `open`: the browser opens and closes it (dialogCommand), and React leaves it alone.
  const byCommand = open === undefined;
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  // Where the pointer went down: a drag that starts inside and ends on the backdrop
  // (selecting text, say) isn't a tap outside.
  const downOnBackdrop = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const el = node(ref.current);
    if (!el || byCommand) return;
    if (open && !el.open) {
      el.showModal();
      el.scrollTop = 0; // the element stays in the page, so it would reopen where it was left
      // Start on the dialog itself, not its first button: screen readers read the title
      // and description, Tab moves into it, and no focus ring flashes on Close.
      el.focus();
    } else if (!open && el.open) el.close();
  }, [open]);

  // Closed by the browser some other way (a form with method="dialog"): tell the caller.
  useEffect(() => {
    const el = node(ref.current);
    if (!el || byCommand) return;
    const onNativeClose = () => {
      if (open) onCloseRef.current();
    };
    el.addEventListener('close', onNativeClose);
    return () => el.removeEventListener('close', onNativeClose);
  }, [open]);

  return (
    <dialog
      ref={ref}
      id={props.id}
      data-slot="dialog"
      tabIndex={-1}
      closedby={byCommand ? 'any' : undefined}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={
        byCommand
          ? undefined
          : (e) => {
              // Escape: let the caller decide, so `open` stays the one source of truth.
              e.preventDefault();
              onClose();
            }
      }
      onPointerDown={
        byCommand
          ? undefined
          : (e) => {
              downOnBackdrop.current = e.target === e.currentTarget;
            }
      }
      onClick={
        byCommand
          ? undefined
          : (e) => {
              // The backdrop belongs to the <dialog> itself; the content fills it edge to edge.
              if (e.target === e.currentTarget && downOnBackdrop.current) onClose();
              downOnBackdrop.current = false;
            }
      }
      className={cn(
        // A plain box as tall as its content, up to the cap, that scrolls itself; the title and
        // footer stick to its edges. Not a flex column with a growing body: Safari sizes that
        // from the body's flex-basis (0), which squashed the body to a sliver.
        'bg-card text-card-foreground backdrop:bg-black/50 m-0 overflow-y-auto overscroll-contain border p-0 shadow-lifted outline-none',
        // Phones: a sheet along the bottom, clear of the home bar.
        'top-auto bottom-0 left-0 max-h-[92svh] w-full max-w-none rounded-t-xl',
        // Wider: a card in the middle.
        'sm:inset-0 sm:m-auto sm:h-fit sm:max-h-[85svh] sm:w-[calc(100%-3rem)] sm:max-w-lg sm:rounded-xl',
        className,
      )}
    >
      <div className="bg-card sticky top-0 z-10 flex items-start gap-2 border-b px-4 pt-3 pb-3 sm:px-6 sm:pt-5 sm:pb-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1 pt-2">
          <h2 id={titleId} className="text-xl leading-tight font-bold break-words">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="text-muted-foreground text-sm">
              {description}
            </p>
          )}
        </div>
        <button
          {...(byCommand ? dialogCommand(props.id, 'close') : { type: 'button' as const, onClick: onClose })}
          aria-label="Close"
          className="hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring/60 -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-md outline-none focus-visible:ring-[3px]"
        >
          {closeIcon}
        </button>
      </div>
      <div className="flex flex-col gap-4 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
        {children}
      </div>
      {footer && (
        <div className="bg-card sticky bottom-0 z-10 flex flex-col-reverse gap-2 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6 sm:pb-4">{footer}</div>
      )}
    </dialog>
  );
}
