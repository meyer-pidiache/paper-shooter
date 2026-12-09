export type CopyInvite = (code: string, kind: 'code' | 'link') => Promise<void>;

export function wirePrivateInvite(panel: HTMLElement, copy: CopyInvite) {
  const status = panel.querySelector<HTMLElement>('#inviteStatus');
  const code = panel.querySelector('.selectable-code')?.textContent;
  if (!status || !code) return;
  let latest = 0;
  const wire = (selector: string, kind: 'code' | 'link', confirmation: string) => {
    panel.querySelector(selector)?.addEventListener('click', async () => {
      if (!status.isConnected) return;
      const attempt = ++latest;
      status.textContent = '';
      let message = confirmation;
      try {
        await copy(code, kind);
      } catch {
        message = 'Could not copy. Select and copy the code manually.';
      }
      if (status.isConnected && attempt === latest) status.textContent = message;
    });
  };
  wire('#copyCodeBtn', 'code', 'Code copied.');
  wire('#shareInviteBtn', 'link', 'Invite link copied.');
}
