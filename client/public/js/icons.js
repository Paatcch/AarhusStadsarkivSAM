// Inline SVG-ikoner (arver farve via currentColor).

const s = paths =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const icons = {
    search: s('<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5l-4.5-4.5"/>'),
    chevronDown: s('<path d="M5 9l7 7 7-7"/>'),
    chevronUp: s('<path d="M5 15l7-7 7 7"/>'),
    chevronRight: s('<path d="M9 5l7 7-7 7"/>'),
    lock: s('<rect x="6" y="11" width="12" height="9" rx="1.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>'),
    lockFilled: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.5 10V8a4.5 4.5 0 0 1 9 0v2h.5A1.5 1.5 0 0 1 18.5 11.5v8A1.5 1.5 0 0 1 17 21H7a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 7 10zm2 0h5V8a2.5 2.5 0 0 0-5 0z"/></svg>`,
    user: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6.5" r="4" fill="currentColor"/><path fill="currentColor" d="M8 12h8l1.5 9h-11z"/></svg>`,
    gear: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M10.3 2h3.4l.5 2.6a7.6 7.6 0 0 1 1.9 1.1l2.5-.9 1.7 2.9-2 1.7a7.7 7.7 0 0 1 0 2.2l2 1.7-1.7 2.9-2.5-.9a7.6 7.6 0 0 1-1.9 1.1l-.5 2.6h-3.4l-.5-2.6a7.6 7.6 0 0 1-1.9-1.1l-2.5.9-1.7-2.9 2-1.7a7.7 7.7 0 0 1 0-2.2l-2-1.7 1.7-2.9 2.5.9a7.6 7.6 0 0 1 1.9-1.1zM12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z"/></svg>`,
    logout: s('<path d="M4 12h11"/><path d="M11 8l4 4-4 4"/><path d="M19 5v14"/>'),
    back: s('<path d="M14 4h4.5a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M9 8l-4 4 4 4"/><path d="M5 12h10"/>'),
    save: s('<path d="M5 3.5h11.5l3 3V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5z"/><path d="M7.5 3.5v5h8v-5"/><rect x="7" y="13" width="10" height="7.5"/>'),
    addDoc: s('<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5"/><path d="M12 11v6M9 14h6"/>'),
    exportDoc: s('<path d="M13 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h9a1.5 1.5 0 0 0 1.5-1.5V17"/><path d="M13 3l4 4v3"/><path d="M11 13.5h10"/><path d="M18 10.5l3 3-3 3"/>'),
    swap:s('<path d="M4 8h14l-3.5-3.5"/><path d="M20 16H6l3.5 3.5"/>'),
    menu: s('<path d="M4 6.5h16M4 12h16M4 17.5h16"/>'),
    image: s('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8.5 8"/>'),
    minimize: s('<path d="M6 18h12"/>'),
    maximize: s('<rect x="6" y="6" width="12" height="12" rx="1.5"/>'),
    close: s('<path d="M6 6l12 12M18 6L6 18"/>'),
    undo: s('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
    redo: s('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'),
    // Fortryd/gentag af rækkefølgen i jobs-listen: pil + listelinjer, så de kan skelnes fra felt-fortryd
    orderUndo: s('<path d="M7 11 3 7l4-4"/><path d="M3 7h9a4 4 0 0 1 4 4"/><path d="M11 15h10M11 19h10M15 11h6"/>'),
    orderRedo: s('<path d="m17 11 4-4-4-4"/><path d="M21 7h-9a4 4 0 0 0-4 4"/><path d="M3 15h10M3 19h10M3 11h6"/>'),
    sort: s('<path d="M7 4v16"/><path d="m3 16 4 4 4-4"/><path d="M17 20V4"/><path d="m13 8 4-4 4 4"/>'),
    list: s('<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.5" cy="6.5" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="17.5" r="1" fill="currentColor"/>'),
    note: s('<path d="M6 3.5h9l4 4V20a.5.5 0 0 1-.5.5h-12A.5.5 0 0 1 6 20z"/><path d="M14.5 3.5V8h4.5"/><path d="M9 12h6M9 15.5h6"/>'),
    external: s('<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
    warning: s('<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.1"/>'),
    dots: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>`,
    plus: s('<path d="M12 5v14M5 12h14"/>'),
    // Vindue-baseret gui slået til
    window: s('<rect x="3" y="4.5" width="18" height="15" rx="1.5"/><path d="M3 8.5h18"/><path d="M6 6.5h.01M8.5 6.5h.01"/>'),
    eye: s('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    eyeOff: s('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 20 20 4"/>'),
    copy: s('<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="1.5"/><path d="M15.5 8.5V5.5A1.5 1.5 0 0 0 14 4H5.5A1.5 1.5 0 0 0 4 5.5V14a1.5 1.5 0 0 0 1.5 1.5h3"/>'),
    // Clips fra design-images/Icons (clip_icon_whole) – farven arves, så det kan skifte på blå baggrund
    clipWhole: `<svg viewBox="0 0 14 24" fill="none" aria-hidden="true"><path d="M12.25 23.25V3.25C12.25 2.14543 11.3546 1.25 10.25 1.25H3.25C2.14543 1.25 1.25 2.14546 1.25 3.25003C1.25 10.1186 1.25 16.9747 1.25 20.2549C1.25 21.3595 2.14543 22.25 3.25 22.25H5.25C6.35457 22.25 7.25 21.3546 7.25 20.25V6.25" stroke-width="2.5" stroke="currentColor"/></svg>`,
};
