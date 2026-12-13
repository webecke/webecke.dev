// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog, dialogCommand } from '../src';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

const dialog = () => host.querySelector('dialog')!;
const render = (el: React.ReactElement) => act(() => root.render(el));

/** A page that owns `open`, as an app would. */
function Page({ onClose }: { onClose?: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <Dialog
      open={open}
      onClose={() => {
        onClose?.();
        setOpen(false);
      }}
      title="Rename the couch"
      description="Everyone on it sees the new name."
      footer={<button>Save</button>}
    >
      <input aria-label="Name" />
    </Dialog>
  );
}

function pointer(el: Element, type: 'pointerdown' | 'click') {
  el.dispatchEvent(new MouseEvent(type, { bubbles: true }));
}

describe('Dialog', () => {
  it('names itself by its title and describes itself, with a 44px close button', () => {
    const out = renderToStaticMarkup(<Dialog open={false} onClose={() => {}} title="Rename" description="Pick a name" />);
    const labelledBy = out.match(/aria-labelledby="([^"]+)"/)![1];
    const describedBy = out.match(/aria-describedby="([^"]+)"/)![1];
    expect(out).toContain(`<h2 id="${labelledBy}"`);
    expect(out).toContain(`<p id="${describedBy}"`);
    expect(out).toMatch(/aria-label="Close"[^>]*size-11|size-11[^>]*aria-label="Close"/);
    // Closed until JavaScript opens it: never `open` in server markup.
    expect(out).not.toMatch(/<dialog[^>]*\sopen(=|\s|>)/);
    expect(renderToStaticMarkup(<Dialog open={false} onClose={() => {}} title="x" />)).not.toContain('aria-describedby');
  });

  it('opens as a modal (showModal, not show) and closes when `open` goes false', () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const show = vi.spyOn(HTMLDialogElement.prototype, 'show');
    render(<Dialog open onClose={() => {}} title="t" />);
    expect(showModal).toHaveBeenCalledTimes(1);
    expect(show).not.toHaveBeenCalled();
    expect(dialog().open).toBe(true);
    expect(document.activeElement).toBe(dialog()); // starts on itself, not on Close
    render(<Dialog open={false} onClose={() => {}} title="t" />);
    expect(dialog().open).toBe(false);
  });

  it('closes on Escape through the caller, so `open` stays in charge', () => {
    const onClose = vi.fn();
    render(<Dialog open onClose={onClose} title="t" />);
    const cancel = new Event('cancel', { cancelable: true });
    act(() => {
      dialog().dispatchEvent(cancel);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(cancel.defaultPrevented).toBe(true); // the browser doesn't close it behind React's back
    expect(dialog().open).toBe(true);
  });

  it('closes on the close button and on a tap outside', () => {
    const onClose = vi.fn();
    render(<Page onClose={onClose} />);
    act(() => (host.querySelector('[aria-label="Close"]') as HTMLButtonElement).click());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog().open).toBe(false);

    render(<Page key="again" onClose={onClose} />);
    act(() => {
      pointer(dialog(), 'pointerdown');
      pointer(dialog(), 'click');
    });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(dialog().open).toBe(false);
  });

  it("stays open for taps inside, and for a drag that starts inside and ends outside", () => {
    const onClose = vi.fn();
    render(<Page onClose={onClose} />);
    const input = host.querySelector('input')!;
    act(() => {
      pointer(input, 'pointerdown');
      pointer(input, 'click');
    });
    act(() => {
      // Selecting text: down inside, up on the backdrop, so the click lands on <dialog>.
      pointer(input, 'pointerdown');
      pointer(dialog(), 'click');
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog().open).toBe(true);
  });

  it('tells the caller when the browser closes it some other way', () => {
    const onClose = vi.fn();
    render(<Page onClose={onClose} />);
    act(() => dialog().close());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Dialog without JavaScript (an id and no `open`)', () => {
  it('is opened and closed by the browser: command buttons, closedby, never open in the markup', () => {
    const out = renderToStaticMarkup(
      <>
        <button {...dialogCommand('rename', 'show-modal')}>Rename</button>
        <Dialog id="rename" title="Rename" footer={<button {...dialogCommand('rename', 'close')}>Cancel</button>}>
          <form method="post" />
        </Dialog>
      </>,
    );
    expect(out).toContain('<button type="button" command="show-modal" commandfor="rename">Rename</button>');
    expect(out).toMatch(/<dialog id="rename"[^>]*closedby="any"/);
    expect(out).not.toMatch(/<dialog[^>]*\sopen(=|\s|>)/);
    expect(out).toMatch(/<button type="button" command="close" commandfor="rename"[^>]*aria-label="Close"/);
    expect(out).toContain('<button type="button" command="close" commandfor="rename">Cancel</button>');
  });

  it('leaves opening, Escape and taps outside to the browser', () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    render(<Dialog id="rename" title="Rename" />);
    expect(showModal).not.toHaveBeenCalled();
    const cancel = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(false);
  });

  it('a controlled Dialog doesn’t get closedby or commands', () => {
    const out = renderToStaticMarkup(<Dialog open={false} onClose={() => {}} title="x" />);
    expect(out).not.toContain('closedby');
    expect(out).not.toContain('command');
  });
});
