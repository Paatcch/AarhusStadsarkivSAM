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
    // design-images/Icons/settings_icon.svg (farven arves, så den kan blive mørkere ved hover)
    gear: `<svg viewBox="0 0 30 30" aria-hidden="true"><path fill="currentColor" d="M12.6282 0C11.8757 0 11.2324 0.507885 11.0879 1.21289L10.5632 3.78515C9.2738 4.25069 8.08155 4.9011 7.03463 5.72168L4.4511 4.87207C3.73944 4.63806 2.95645 4.91903 2.57941 5.54003L0.210669 9.45995C-0.164796 10.0825 -0.0281513 10.8727 0.538974 11.3437L2.61009 13.0635C2.50239 13.6955 2.43213 14.3389 2.43213 15C2.43213 15.6611 2.50239 16.3045 2.61009 16.9365L0.538974 18.6563C-0.0281513 19.1273 -0.164796 19.9175 0.210669 20.54L2.57941 24.46C2.95488 25.0825 3.73944 25.3634 4.4511 25.1309L7.03463 24.2813C8.08122 25.1013 9.27439 25.7495 10.5632 26.2148L11.0879 28.7871C11.2324 29.4921 11.8757 30 12.6282 30H17.3718C18.1243 30 18.7676 29.4921 18.9121 28.7871L19.4368 26.2148C20.7262 25.7493 21.9185 25.0989 22.9654 24.2783L25.5489 25.1279C26.2606 25.3619 27.0435 25.0825 27.4206 24.46L29.7893 20.5371C30.1648 19.9146 30.0282 19.1273 29.461 18.6563L27.3899 16.9365C27.4976 16.3045 27.5679 15.6611 27.5679 15C27.5679 14.3389 27.4976 13.6955 27.3899 13.0635L29.461 11.3437C30.0282 10.8727 30.1648 10.0825 29.7893 9.45995L27.4206 5.54003C27.0451 4.91753 26.2606 4.63662 25.5489 4.86912L22.9654 5.71874C21.9188 4.89867 20.7256 4.25048 19.4368 3.78515L18.9121 1.21289C18.7676 0.507885 18.1243 0 17.3718 0H12.6282ZM15 9.00001C18.4703 9.00001 21.2839 11.6865 21.2839 15C21.2839 18.3135 18.4703 21 15 21C11.5297 21 8.71607 18.3135 8.71607 15C8.71607 11.6865 11.5297 9.00001 15 9.00001Z"/></svg>`,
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
    // Vindue baseret gui: "et vindue" (låst) og "flere vinduer" (stablede vinduer)
    window: s('<rect x="3" y="4.5" width="18" height="15" rx="1.5"/><path d="M3 8.5h18"/><path d="M6 6.5h.01M8.5 6.5h.01"/>'),
    windows: s('<rect x="7.5" y="3" width="13.5" height="11" rx="1.2"/><path d="M7.5 6h13.5"/><path d="M4.5 7.5H3.8A.8.8 0 0 0 3 8.3v11.9a.8.8 0 0 0 .8.8h11.9a.8.8 0 0 0 .8-.8V17"/><path d="M3 11h4.5"/>'),
    // Skabelon (et skema-layout): gem skabelon / tilføj skabelon
    template: s('<rect x="3.5" y="3.5" width="17" height="17" rx="1.5"/><path d="M3.5 8.5h17M9.5 8.5v12"/>'),
    templateSave: s('<path d="M13 20.5H5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5h14A1.5 1.5 0 0 1 20.5 5v7"/><path d="M3.5 8.5h17M9.5 8.5v12"/><path d="M18 15v6M15 18h6"/>'),
    // Markér / fjern markering af alle (image 12): to kasser med flueben
    checkAll: s('<path d="M7 3.5h12A1.5 1.5 0 0 1 20.5 5v12"/><rect x="3.5" y="7" width="13.5" height="13.5" rx="1.5"/><path d="M6.8 13.8l2.7 2.7 4.8-5.4"/>'),
    // Mappe (gruppe, image 14)
    folder: s('<path d="M3.5 18.5V6A1.5 1.5 0 0 1 5 4.5h4.2l2 2.2H19A1.5 1.5 0 0 1 20.5 8.2v1.3"/><path d="M3.5 18.5l2.6-8.2a1.5 1.5 0 0 1 1.4-1h13.7a.8.8 0 0 1 .8 1l-2.4 7.9a1.5 1.5 0 0 1-1.4 1.1H3.5z"/>'),
    pencil: s('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
    trash: s('<path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5.5M14 11v5.5"/>'),
    group: s('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 12.5h10M7 16h6"/>'),
    // Lås rulning (Værktøj): to sider med en kæde imellem
    scrollLock: s('<rect x="3" y="3.5" width="7" height="17" rx="1.2"/><rect x="14" y="3.5" width="7" height="17" rx="1.2"/><path d="M10 10h4M10 14h4"/><path d="M6.5 7.5v4M17.5 7.5v4"/><path d="M5 10l1.5 1.5L8 10M16 10l1.5 1.5L19 10"/>'),
    eye: s('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    eyeOff: s('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 20 20 4"/>'),
    copy: s('<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="1.5"/><path d="M15.5 8.5V5.5A1.5 1.5 0 0 0 14 4H5.5A1.5 1.5 0 0 0 4 5.5V14a1.5 1.5 0 0 0 1.5 1.5h3"/>'),
    // Håndtag til at trække felter i skabeloner
    grip: `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g></svg>`,
    // Kopiér felter – vejledningen (image 16): markér felter -> markér registreringer
    copyStepFields: `<svg viewBox="0 0 64 48" fill="none" aria-hidden="true"><rect x="23" y="3" width="18" height="18" rx="3" fill="currentColor"/><path d="M27.5 12l3 3 6-6.5" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><rect x="4" y="30" width="56" height="9" rx="4.5" stroke="currentColor" stroke-width="1.6"/><path d="M14 34.5h10M28 34.5h4M36 34.5h4M44 34.5h6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`,
    copyStepRegs: `<svg viewBox="0 0 64 48" fill="none" aria-hidden="true"><rect x="23" y="3" width="18" height="18" rx="3" fill="currentColor"/><path d="M27.5 12l3 3 6-6.5" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><rect x="6" y="27" width="52" height="17" rx="1" stroke="currentColor" stroke-width="1.4"/><path d="M6 32.7h52M6 38.3h52" stroke="currentColor" stroke-width="1.2"/><path d="M10 30h14M10 35.5h20M10 41h12" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/><path d="M53 30h1.5M53 35.5h1.5M53 41h1.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`,
    arrowLong: `<svg viewBox="0 0 100 16" fill="none" preserveAspectRatio="none" aria-hidden="true"><path d="M1 8h96M89 2l7 6-7 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`,
    // Clips fra design-images/Icons (clip_icon_whole) – farven arves, så det kan skifte på blå baggrund
    clipWhole: `<svg viewBox="0 0 14 24" fill="none" aria-hidden="true"><path d="M12.25 23.25V3.25C12.25 2.14543 11.3546 1.25 10.25 1.25H3.25C2.14543 1.25 1.25 2.14546 1.25 3.25003C1.25 10.1186 1.25 16.9747 1.25 20.2549C1.25 21.3595 2.14543 22.25 3.25 22.25H5.25C6.35457 22.25 7.25 21.3546 7.25 20.25V6.25" stroke-width="2.5" stroke="currentColor"/></svg>`,
};
