/**
 * Sends a quote to a chat: the words, who said them, and the link to its public page.
 * The link already exists when the buttons show, because phones only open the share
 * sheet straight from a tap, not after waiting for the server.
 */
import { Alert, Button, Dialog } from '@webecke/ui';
import { Check, Copy, Link2Off, LoaderCircle, Share } from 'lucide-react';
import { useEffect, useState } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  /** What to send, link included. Null while the link is being made. */
  message: string | null;
  error: string | null;
  /** Turns the link off. Only for whoever pinned the quote. */
  onTurnOff?: () => Promise<void>;
}

export function ShareDialog({ open, onClose, message, error, onTurnOff }: Props) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    setCopied(false);
    setProblem(null);
  }, [open, message]);
  const canSend = typeof navigator.share === 'function';

  async function send() {
    setProblem(null);
    try {
      // The link goes in the text: some apps drop one or the other when they're separate.
      await navigator.share({ text: message! });
      onClose();
    } catch (err) {
      // AbortError: they closed the share sheet.
      if ((err as Error).name !== 'AbortError') setProblem('Couldn’t open the share menu. Copy it instead.');
    }
  }

  async function copy() {
    setProblem(null);
    try {
      await navigator.clipboard.writeText(message!);
      setCopied(true);
    } catch {
      setProblem('Couldn’t copy. Select the text above and copy it yourself.');
    }
  }

  async function turnOff() {
    setBusy(true);
    setProblem(null);
    try {
      await onTurnOff!();
    } catch (err) {
      setProblem((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Share quote" description="Anyone with the link can see this quote, but not the rest of the board.">
      <div className="flex flex-col gap-4">
        {message ? (
          <>
            <p className="bg-muted max-h-60 overflow-y-auto rounded-lg p-3 [overflow-wrap:anywhere] whitespace-pre-wrap select-text">{message}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              {canSend && (
                <Button type="button" onClick={send}>
                  <Share /> Send
                </Button>
              )}
              <Button type="button" variant={canSend ? 'outline' : 'default'} onClick={copy}>
                {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy'}
              </Button>
              {onTurnOff && (
                <Button type="button" variant="ghost" className="sm:ml-auto" disabled={busy} onClick={turnOff}>
                  {busy ? <LoaderCircle className="animate-spin" /> : <Link2Off />} Turn off link
                </Button>
              )}
            </div>
            <span className="sr-only" role="status">
              {copied ? 'Copied' : ''}
            </span>
          </>
        ) : (
          !error && (
            <p className="text-muted-foreground flex items-center gap-2">
              <LoaderCircle className="size-5 animate-spin" /> Making the link…
            </p>
          )
        )}
        {(problem ?? error) && <Alert variant="destructive">{problem ?? error}</Alert>}
      </div>
    </Dialog>
  );
}
