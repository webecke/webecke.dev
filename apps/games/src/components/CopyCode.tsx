/**
 * A join code you can tap to copy, so it can be pasted into a message. Wraps however
 * the game draws its code (big letters, letter tiles, a header); a tap puts the code
 * (just the code, not the link) on the clipboard and shows "Copied" over it for a moment.
 */
import { cn } from '@webecke/ui';
import { Check } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

/** How long "Copied" shows. */
const SHOWN_MS = 1500;

/**
 * Puts text on the clipboard. Older phones (and pages not on https) have no
 * `navigator.clipboard`, so it falls back to selecting a hidden field and copying that.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    field.remove();
    return copied;
  }
}

export function CopyCode({ code, children, className }: { code: string; children?: ReactNode; className?: string }) {
  const [shown, setShown] = useState<'copied' | 'failed' | null>(null);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(null), SHOWN_MS);
    return () => clearTimeout(t);
  }, [shown]);
  return (
    <button
      type="button"
      onClick={async () => setShown((await copyText(code)) ? 'copied' : 'failed')}
      aria-label={`Code ${code.split('').join(' ')}. Copy it`}
      title="Copy the code"
      className={cn('focus-visible:ring-ring relative cursor-copy rounded-lg outline-none focus-visible:ring-2', className)}
    >
      {children ?? code}
      <span role="status" className="sr-only">
        {shown === 'copied' ? 'Code copied' : shown === 'failed' ? 'Couldn’t copy the code' : ''}
      </span>
      {shown && (
        <span aria-hidden className="absolute inset-0 flex items-center justify-center">
          <span className="flex items-center gap-1 rounded-full bg-black/85 px-3 py-1 font-sans text-sm font-semibold tracking-normal whitespace-nowrap text-white normal-case shadow-md">
            {shown === 'copied' ? (
              <>
                <Check className="size-4" /> Copied
              </>
            ) : (
              'Couldn’t copy'
            )}
          </span>
        </span>
      )}
    </button>
  );
}
