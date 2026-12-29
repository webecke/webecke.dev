/** The text to send: each part and who said it, then the link. Names that couldn't be looked up are left out. */
export function shareMessage(parts: { text: string; name: string }[], code: string, origin: string): string {
  const lines = parts.map(({ text, name }) => `“${text}”${name === 'Someone' || name === '…' ? '' : ` — ${name}`}`);
  return [...lines, `${origin}/q/${code}`].join('\n');
}
