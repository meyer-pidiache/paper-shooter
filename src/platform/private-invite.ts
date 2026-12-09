const inviteParameter = 'invite';

export function readInviteCode(href: string): string | undefined {
  const params = new URLSearchParams(new URL(href).hash.slice(1));
  const [code, duplicate] = params.getAll(inviteParameter);
  return code && duplicate === undefined && /^[a-z0-9]{5}$/i.test(code)
    ? code.toUpperCase()
    : undefined;
}

export async function copyLobbyInvite(code: string, kind: 'code' | 'link'): Promise<void> {
  if (kind === 'code') {
    await navigator.clipboard.writeText(code);
    return;
  }
  const url = new URL(window.location.href);
  url.search = '';
  // Fragments stay in the browser; the private code is not sent to the static host.
  url.hash = new URLSearchParams({ [inviteParameter]: code }).toString();
  await navigator.clipboard.writeText(url.href);
}
