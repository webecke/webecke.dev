import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Alert, Avatar, Button, Checkbox, Input, NativeSelect, Sherryl, Textarea, safePictureUrl } from '../src';

const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe('sizes for phones', () => {
  it('makes buttons 44px tall by default, 36 small, 52 large', () => {
    expect(html(<Button>Save</Button>)).toContain('h-11');
    expect(html(<Button size="sm">Save</Button>)).toContain('h-9');
    expect(html(<Button size="lg">Save</Button>)).toContain('h-13');
    expect(html(<Button size="icon" aria-label="Add" />)).toContain('size-11');
  });

  it('gives fields 16px text, so iOS never zooms in, and 44px height', () => {
    for (const field of [html(<Input />), html(<Textarea />), html(<NativeSelect />)]) {
      expect(field).toContain('text-base');
      expect(field).not.toMatch(/\btext-sm\b/);
    }
    expect(html(<Input />)).toContain('h-11');
  });

  it('makes checkboxes 20px', () => {
    expect(html(<Checkbox />)).toContain('size-5');
  });

  it('lets a caller override classes', () => {
    const out = html(<Button className="h-8">x</Button>);
    expect(out).toContain('h-8');
    expect(out).not.toContain('h-11');
  });
});

describe('Avatar', () => {
  it('shows a picture from this site or over https', () => {
    expect(html(<Avatar name="Sam" src="/avatars/wizard.webp" />)).toContain('src="/avatars/wizard.webp"');
    expect(html(<Avatar name="Sam" src="https://account.webecke.dev/avatars/wizard.webp" />)).toContain('src="https://account.webecke.dev/avatars/wizard.webp"');
  });

  it('shows initials for anything else', () => {
    for (const src of ['javascript:alert(1)', '//evil.example.com/a.png', 'http://example.com/a.png', 'data:image/png;base64,AA', '', null]) {
      const out = html(<Avatar name="Sam Example" src={src} />);
      expect(out).not.toContain('<img');
      expect(out).toContain('SE');
    }
    expect(safePictureUrl('//evil.example.com/a.png')).toBeNull();
  });
});

describe('Alert', () => {
  it('announces errors right away and other notes politely', () => {
    expect(html(<Alert variant="destructive">No</Alert>)).toContain('role="alert"');
    expect(html(<Alert>Saved</Alert>)).toContain('role="status"');
  });
});

describe('Sherryl', () => {
  it('loads from account.webecke.dev unless told otherwise', () => {
    expect(html(<Sherryl pose="waving" />)).toContain('src="https://account.webecke.dev/sherryl/waving.webp"');
    expect(html(<Sherryl pose="waving" art="/sherryl" />)).toContain('src="/sherryl/waving.webp"');
  });

  it('shows the still to people who reduce motion', () => {
    const out = html(<Sherryl pose="waiting" />);
    expect(out).toContain('/sherryl/animated/waiting.webp');
    expect(out).toMatch(/<source media="\(prefers-reduced-motion: reduce\)" srcSet="[^"]*\/sherryl\/waiting\.webp"/);
  });
});
