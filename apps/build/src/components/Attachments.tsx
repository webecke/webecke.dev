/**
 * Screenshots a builder is about to send: an attach button (the phone's own photo
 * picker), pasting or dropping pictures on a laptop, and previews with a remove button
 * each. `useAttachments()` holds them; `<Attachments>` shows them.
 */
import { Button } from '@webecke/ui';
import { ImagePlus, LoaderCircle, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { MAX_ATTACHMENTS } from '../../shared/build';
import { shrinkScreenshot } from '../screenshots';

export interface Attachment {
  id: string;
  blob: Blob;
  /** A blob: URL for the preview; let go of when it's removed. */
  url: string;
}

const imagesIn = (files: Iterable<File>) => [...files].filter((f) => f.type.startsWith('image/'));

export function useAttachments() {
  const [items, setItems] = useState<Attachment[]>([]);
  const [preparing, setPreparing] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const live = useRef(items);
  live.current = items;
  // Let go of every preview when the page goes.
  useEffect(() => () => live.current.forEach((a) => URL.revokeObjectURL(a.url)), []);

  const add = useCallback(async (files: File[]) => {
    setError(null);
    const room = MAX_ATTACHMENTS - live.current.length;
    if (files.length > room) setError(`Up to ${MAX_ATTACHMENTS} screenshots at a time.`);
    const take = files.slice(0, Math.max(0, room));
    setPreparing((n) => n + take.length);
    for (const file of take) {
      try {
        const blob = await shrinkScreenshot(file);
        const item = { id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob) };
        setItems((xs) => (xs.length < MAX_ATTACHMENTS ? [...xs, item] : (URL.revokeObjectURL(item.url), xs)));
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setPreparing((n) => n - 1);
      }
    }
  }, []);

  const remove = useCallback((id: string) => {
    setItems((xs) => {
      const gone = xs.find((a) => a.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return xs.filter((a) => a.id !== id);
    });
  }, []);

  const clear = useCallback(() => {
    live.current.forEach((a) => URL.revokeObjectURL(a.url));
    setItems([]);
    setError(null);
  }, []);

  /** For a text box: a pasted picture (a screenshot copied on a laptop) is attached. */
  const onPaste = useCallback(
    (e: ClipboardEvent) => {
      const files = imagesIn(e.clipboardData.files);
      if (!files.length) return;
      e.preventDefault();
      void add(files);
    },
    [add],
  );

  /** For a form: pictures dropped on it are attached. */
  const dropProps = {
    onDragOver: (e: DragEvent) => {
      if ([...e.dataTransfer.items].some((i) => i.kind === 'file')) e.preventDefault();
    },
    onDrop: (e: DragEvent) => {
      const files = imagesIn(e.dataTransfer.files);
      if (!files.length) return;
      e.preventDefault();
      void add(files);
    },
  };

  return { items, blobs: items.map((a) => a.blob), preparing: preparing > 0, error, add, remove, clear, onPaste, dropProps };
}

export function Attachments({ state, disabled }: { state: ReturnType<typeof useAttachments>; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const full = state.items.length >= MAX_ATTACHMENTS;
  return (
    <div className="flex flex-col gap-2">
      {(state.items.length > 0 || state.preparing) && (
        <ul className="flex flex-wrap gap-3" aria-label="Screenshots to send">
          {state.items.map((a, i) => (
            <li key={a.id} className="border-border bg-card relative rounded-md border p-1">
              <img src={a.url} alt={`Screenshot ${i + 1}`} className="h-24 w-auto max-w-40 rounded-sm object-contain" />
              <button
                type="button"
                onClick={() => state.remove(a.id)}
                disabled={disabled}
                aria-label={`Remove screenshot ${i + 1}`}
                className="focus-visible:ring-ring absolute -top-3 -right-3 flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
              >
                <span className="bg-background border-border text-foreground flex size-7 items-center justify-center rounded-full border">
                  <X className="size-4" />
                </span>
              </button>
            </li>
          ))}
          {state.preparing && (
            <li className="border-border text-muted-foreground flex h-[6.5rem] w-20 items-center justify-center rounded-md border" aria-label="Getting the screenshot ready">
              <LoaderCircle className="size-5 animate-spin" />
            </li>
          )}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={disabled || full}>
          <ImagePlus /> screenshot
        </Button>
        <span className="text-muted-foreground text-sm">
          {full ? `That’s ${MAX_ATTACHMENTS}, the most at once.` : 'Show the bot what you mean. Crop out anything private.'}
        </span>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          void state.add(files);
        }}
      />
      {state.error && (
        <p className="text-destructive text-sm" role="alert">
          {state.error}
        </p>
      )}
    </div>
  );
}
