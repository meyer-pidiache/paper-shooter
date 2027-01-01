const marks = {
  aim: '<circle cx="12" cy="12" r="6"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/>',
  fire: '<path d="M12 2v5m0 10v5M2 12h5m10 0h5M5 5l2 2m10 10 2 2m0-14-2 2M7 17l-2 2"/><path d="m12 8 4 4-4 4-4-4z"/>',
  jump: '<path d="M12 16V4m-5 5 5-5 5 5M5 20h14"/>',
  sprint:
    '<path d="m9 16 5-4-2-4H7l-3 3m6 9H4m10-8 5 2 2-2m-9 2 3 6h5"/><circle cx="15.5" cy="4.5" r="1.5"/>',
  crouch: '<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
  dash: '<path d="m10 6 6 6-6 6m6-12 6 6-6 6M3 8h4m-6 4h7m-5 4h4"/>',
  grapple:
    '<path d="M12 3v12a4 4 0 0 0 8 0v-4l-3 3M12 15a4 4 0 0 1-8 0v-4l3 3"/><circle cx="12" cy="4" r="2"/>',
  melee: '<path d="m8 16 9-12 4-1-1 4-12 11m-3-5 6 6m-4-3-4 4 1 1 4-4"/>',
  grenade:
    '<path d="M10 8V5h5v3m-5-3V3h6l3 3m-6 2c4 0 7 3 7 7s-3 6-7 6-7-2-7-6 3-7 7-7Z"/><path d="M10 12h6m-7 4h8"/>',
  nextWeapon: '<path d="M4 8h16l-4-4m4 12H4l4 4"/>',
  reload: '<path d="M20 10a8 8 0 1 0-2 8m2-14v6h-6"/>',
  pause: '<path d="M9 5v14m6-14v14" stroke-width="3"/>',
  score: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h2m3 0h5M7 14h2m3 0h5"/>',
  radial: '<path d="M4 14a8 8 0 0 1 16 0M12 9v2m-5 1 1 2m9-2-1 2"/><circle cx="12" cy="17" r="2"/>',
} as const;

type Icon = keyof typeof marks;

export function touchIcon(icon: Icon) {
  return `<svg aria-hidden="true" focusable="false" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${marks[icon]}</svg>`;
}

export const touchLabels: Record<Icon, string> = {
  aim: 'Aim / block (drag to look)',
  fire: 'Fire (drag to look)',
  jump: 'Jump',
  sprint: 'Sprint',
  crouch: 'Crouch / slide',
  dash: 'Dash',
  grapple: 'Grapple',
  melee: 'Melee (katana)',
  grenade: 'Grenade',
  nextWeapon: 'Next weapon',
  reload: 'Reload',
  pause: 'Pause',
  score: 'Scoreboard (hold)',
  radial: 'More actions (hold and drag)',
};

export type TouchIcon = Icon;
