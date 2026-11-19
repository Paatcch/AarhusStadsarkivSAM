// Registreringsskema-siden.
//
// Venstre: ét eller to skemaer (split screen, når et job trækkes over på skemaet).
// Højre: Registreringsjobs (øverst) og værktøjer (nederst). Listen og værktøjerne
// gælder altid det aktive skema (tynd mørkeblå kant når der er to).

import { h, norm, onOutsideClick, today, toast, dialog } from '../util.js';
import { icons } from '../icons.js';
import { getRegistration, saveRegistration, canOpenRegistration, markJobsOpened } from '../store.js';
import { spellField, closeSpellMenu, setSpellContext } from '../spell.js';
import { combobox } from '../combo.js';
import { categoryDrop } from '../catdrop.js';
import { dateField, formatDisplayDate, startAfterEnd, isFutureDate } from '../date.js';
import { loadTemplates, templateById, resolveSections, hiddenKeys, fieldDef, loadLayout, saveLayout, addTemplate, deleteTemplate } from '../templates.js';
import { notesPanel, hasNote, fieldNotesFor, addFieldNote, pruneFieldNotes, isEmpty as noteIsEmpty } from '../notes.js';
import { fileStage, FILE_CHANNEL } from '../filedoc.js';
import { entityPanel } from '../entities.js';
import { entityInput, multiField, splitMulti, MULTI_SEP } from '../entityfield.js';
import { createWindowing } from '../windows.js';

// Alle værktøjerne i rækkefølge. Er der ikke plads til dem alle i fanerne, ryger
// den længst til højre ned i burgermenuen (og kommer tilbage, når der er plads).
const ALL_TOOLS = ['Navigation', 'Værktøj', 'Noter', 'Opret entitet', 'Grupper', 'Hjælp'];
const STACKED = '(max-width: 760px)'; // samme grænse som i style.css

// Huskes mellem besøg på siden.
const ui = { headerCollapsed: false, tool: 'Navigation', toolsRatio: null, sideW: null, sideH: null, split: 0.5, showHidden: false, windowed: false, scrollLock: false };

const pct = x => `${(x * 100).toFixed(3)}%`;
const isStacked = () => matchMedia(STACKED).matches;
const SPLIT_MIN = 280; // mindste bredde på hvert skema ved split screen side om side

export function renderSkemaPage(root, { regKey, jobId, user, navigate }) {
    const original = getRegistration(regKey);
    if (!original) {
        root.append(h('div', { class: 'notfound' }, h('p', {}, 'Registreringen blev ikke fundet.'), h('a', { href: '#/' }, 'Tilbage til Aktuelle jobs')));
        return { isDirty: () => false };
    }
    if (!canOpenRegistration(original, user)) {
        root.append(
            h(
                'div',
                { class: 'notfound' },
                h('p', {}, `Registreringen “${original.title}” er låst. Kun ejeren (${original.owner}) kan åbne den.`),
                h('a', { href: '#/' }, 'Tilbage til Aktuelle jobs'),
            ),
        );
        return { isDirty: () => false };
    }
    document.title = `SAM – ${original.title}`;
    setSpellContext({ userId: user.id, regKey });

    // Der arbejdes på en kopi; den gemmes først når brugeren trykker gem.
    const reg = structuredClone(original);
    reg.groups ||= [];
    const changedJobs = new Set();
    let dirty = false;
    let jobQuery = '';
    let destroyed = false;
    const cleanups = [];

    const views = [];
    let active = null;

    // ------------------------------------------------------------ Er der ændringer?
    // Registreringen sammenlignes med den gemte udgave. Fortryder man alt, eller
    // skriver man i et tomt felt og sletter det igen, er der ingen ændringer.
    const htmlText = html => {
        if (!html) return '';
        const t = document.createElement('template');
        t.innerHTML = html;
        return t.content.textContent.trim() ? html : '';
    };
    const jobSig = j =>
        JSON.stringify([
            j.id,
            j.name,
            Object.keys(j.fields || {})
                .filter(k => String(j.fields[k] ?? '').trim() !== '')
                .sort()
                .map(k => [k, j.fields[k]]),
            htmlText(j.note),
            j.file?.name || null,
        ]);
    const regSig = r =>
        JSON.stringify([
            r.jobs.map(jobSig),
            (r.noteGroups || []).filter(g => htmlText(g.html)).map(g => [g.jobIds, g.html]),
            (r.fieldNotes || []).filter(n => htmlText(n.html)).map(n => [n.key, n.jobIds, n.html]),
            (r.groups || []).map(g => [g.id, g.name, g.jobIds]),
        ]);
    let savedSig = regSig(original);
    let savedJobSigs = new Map(original.jobs.map(j => [j.id, jobSig(j)]));
    let dirtyRaf = 0;
    const computeDirty = () => {
        cancelAnimationFrame(dirtyRaf);
        dirtyRaf = 0;
        dirty = regSig(reg) !== savedSig;
        saveBtn.classList.toggle('dirty', dirty);
        saveBtn.title = dirty ? 'Gem registreringen (Ctrl+S) – der er ændringer, som ikke er gemt' : 'Gem registreringen (Ctrl+S) – alt er gemt';
        saveBtn.setAttribute('aria-label', saveBtn.title);
        return dirty;
    };
    // Kaldes efter hver ændring; selve sammenligningen sker én gang pr. billede
    function setDirty() {
        if (!dirtyRaf) dirtyRaf = requestAnimationFrame(computeDirty);
    }
    cleanups.push(() => cancelAnimationFrame(dirtyRaf));

    // ------------------------------------------------------------ Header (hvid bjælke)

    function toolBtn(icon, label, onclick, text) {
        return h(
            'button',
            { type: 'button', class: 'tool-icon' + (text ? ' with-text' : ''), title: label, 'aria-label': text ? null : label, onclick },
            h('span', { class: 'icon', html: icon }),
            text || null,
        );
    }

    // 1. ikon lukker siden, 2. gemmer, derefter plusset der viser skjulte felter
    // igen, eksport (gør endnu ingenting – "Find fejl" er fjernet), "Gem skabelon"
    // og "Tilføj skabelon", knappen til vindue baseret gui (et vindue <-> flere
    // vinduer) og til sidst fortryd (Ctrl+Z) og gentag (Ctrl+Y).
    // Efter en fed lodret streg: Sortér, lige over registreringsvinduet.
    const saveBtn = toolBtn(icons.save, 'Gem registreringen (Ctrl+S)', save);
    saveBtn.classList.add('save-btn');
    const undoBtn = toolBtn(icons.undo, 'Fortryd (Ctrl+Z)', () => undoField());
    const redoBtn = toolBtn(icons.redo, 'Gentag (Ctrl+Y)', () => redoField());
    const sortBtn = toolBtn(icons.sort, 'Sortér registreringerne', () => toggleSortMenu(), 'Sortér');
    const winBtn = toolBtn(icons.window, 'Åben vindue baseret gui', () => setWindowed(!ui.windowed));
    winBtn.classList.add('win-toggle');
    undoBtn.classList.add('hist-undo');
    redoBtn.classList.add('hist-redo');
    sortBtn.classList.add('sort-btn');
    sortBtn.setAttribute('aria-haspopup', 'true');
    sortBtn.setAttribute('aria-expanded', 'false');
    const sortMenu = h('div', { class: 'sort-menu', role: 'menu', hidden: true });

    // Plus: felter der er skjult, kan vises igen (grupperet efter deres afsnit)
    const unhideBtn = toolBtn(icons.plus, 'Vis skjulte felter igen', () => toggleUnhideMenu());
    unhideBtn.classList.add('unhide-btn');
    unhideBtn.setAttribute('aria-haspopup', 'true');
    unhideBtn.setAttribute('aria-expanded', 'false');
    const unhideMenu = h('div', { class: 'head-drop unhide-menu', role: 'menu', hidden: true });
    // Gem skabelon / Tilføj skabelon (rulleliste med de gemte skabeloner)
    const saveTplBtn = toolBtn(icons.templateSave, 'Gem de skjulte felter som en skabelon', () => saveAsTemplate(), h('span', { class: 'tpl-text' }, 'Gem skabelon'));
    saveTplBtn.classList.add('tpl-btn', 'save-tpl-btn');
    const addTplBtn = toolBtn(icons.template, 'Læg en gemt skabelon på skemaet', () => toggleTplMenu(), h('span', { class: 'tpl-text' }, 'Tilføj skabelon'));
    addTplBtn.append(h('span', { class: 'icon tpl-caret', html: icons.chevronDown }));
    addTplBtn.classList.add('tpl-btn', 'add-tpl-btn');
    addTplBtn.setAttribute('aria-haspopup', 'true');
    addTplBtn.setAttribute('aria-expanded', 'false');
    const tplMenu = h('div', { class: 'head-drop tpl-menu', role: 'menu', hidden: true });

    // Headeren er delt i to: skemaets knapper til venstre, og lige over
    // registreringsvinduet Sortér – hvid baggrund, adskilt med en fed streg.
    const header = h(
        'div',
        { class: 'skema-header' },
        h(
            'div',
            { class: 'skema-tools', role: 'toolbar', 'aria-label': 'Registrering' },
            toolBtn(icons.back, 'Luk registreringen og gå til Aktuelle jobs', () => navigate('#/')),
            saveBtn,
            h('div', { class: 'head-drop-wrap' }, unhideBtn, unhideMenu),
            toolBtn(icons.exportDoc, 'Eksportér', () => {}),
            saveTplBtn,
            h('div', { class: 'head-drop-wrap' }, addTplBtn, tplMenu),
            winBtn,
            undoBtn,
            redoBtn,
        ),
        h('div', { class: 'jobs-tools', role: 'toolbar', 'aria-label': 'Registreringer' }, h('div', { class: 'sort-wrap' }, sortBtn, sortMenu)),
    );

    // ------------------------------------------------------------ Fortryd / gentag
    // Én fælles historik for felterne og registreringsvinduet (flyt, sortér, ny,
    // dupliker, slet og omdøb). Felter: hver ændring husker værdierne før og efter
    // for de berørte jobs; hurtige tastetryk i samme felt samles til én ændring.
    const fieldHist = { undo: [], redo: [] };
    const sameIds = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

    function updateHistoryButtons() {
        undoBtn.disabled = !fieldHist.undo.length;
        redoBtn.hidden = !fieldHist.redo.length; // vises først når man har fortrudt
    }

    function recordField(f, ids, before, after) {
        const last = fieldHist.undo[fieldHist.undo.length - 1];
        const now = Date.now();
        if (last && last.open && last.key === f.key && sameIds(last.ids, ids) && now - last.t < 1500) {
            last.after = after;
            last.t = now;
        } else {
            fieldHist.undo.push({ key: f.key, ids, before, after, t: now, open: true });
            if (fieldHist.undo.length > 200) fieldHist.undo.shift();
        }
        fieldHist.redo = [];
        updateHistoryButtons();
    }
    const closeFieldEntry = () => {
        const last = fieldHist.undo[fieldHist.undo.length - 1];
        if (last) last.open = false;
    };

    // Et fortryd-trin er enten ét felt { key, ids, before, after } eller flere
    // på én gang { changes: [...] } (fx når kopierede felter indsættes).
    function applyField(entry, which) {
        for (const c of entry.changes || [entry]) {
            for (const id of c.ids) {
                const job = reg.jobs.find(j => j.id === id);
                if (!job) continue;
                job.fields[c.key] = which === 'before' ? c.before.get(id) ?? '' : c.afterMap ? c.afterMap.get(id) ?? '' : c.after;
                job.modifiedAt = Date.now();
                changedJobs.add(id);
            }
            for (const v of views) refreshField(v, c.key, { force: true });
        }
        setDirty(true);
    }
    function pushHistory(entry) {
        closeFieldEntry();
        fieldHist.undo.push(entry);
        if (fieldHist.undo.length > 200) fieldHist.undo.shift();
        fieldHist.redo = [];
        updateHistoryButtons();
    }
    function undoField() {
        const e = fieldHist.undo.pop();
        if (!e) return;
        e.open = false;
        if (e.list) applyList(e, 'before');
        else applyField(e, 'before');
        fieldHist.redo.push(e);
        updateHistoryButtons();
        if (e.list) toast(`Fortrudt: ${e.label}`);
        else flashField(e.key ?? e.changes[0]?.key);
    }
    function redoField() {
        const e = fieldHist.redo.pop();
        if (!e) return;
        if (e.list) applyList(e, 'after');
        else applyField(e, 'after');
        fieldHist.undo.push(e);
        updateHistoryButtons();
        if (e.list) toast(`Gentaget: ${e.label}`);
        else flashField(e.key ?? e.changes[0]?.key);
    }

    // Ændringer i registreringsvinduet: et øjebliksbillede før og efter.
    //   kind 'order'  -> kun rækkefølgen
    //   kind 'rename' -> kun navnene
    //   kind 'jobs'   -> registreringerne, deres noter og grupper (ny, dupliker, slet)
    function snapshot(kind) {
        const sel = { ids: [...active.selected], anchor: active.anchor };
        if (kind === 'order') return { order: orderOf(), sel };
        if (kind === 'rename') return { names: reg.jobs.map(j => [j.id, j.name]), sel };
        return {
            jobs: structuredClone(reg.jobs),
            noteGroups: structuredClone(reg.noteGroups || []),
            fieldNotes: structuredClone(reg.fieldNotes || []),
            groups: structuredClone(reg.groups || []),
            sel,
        };
    }
    /** Kør en ændring i registreringsvinduet, så den kan fortrydes (Ctrl+Z) og gentages (Ctrl+Y). */
    function recordList(kind, label, fn) {
        const before = snapshot(kind);
        const result = fn();
        if (result === false) return result;
        pushHistory({ list: true, kind, label, before, after: snapshot(kind), t: Date.now() });
        return result;
    }
    function applyList(entry, which) {
        const s = entry[which];
        if (entry.kind === 'order') {
            setOrder(s.order);
        } else if (entry.kind === 'rename') {
            const names = new Map(s.names);
            for (const j of reg.jobs) if (names.has(j.id) && j.name !== names.get(j.id)) {
                j.name = names.get(j.id);
                changedJobs.add(j.id);
            }
        } else {
            reg.jobs = structuredClone(s.jobs);
            reg.noteGroups = structuredClone(s.noteGroups);
            reg.fieldNotes = structuredClone(s.fieldNotes);
            reg.groups = structuredClone(s.groups);
            reg.jobs.forEach(j => changedJobs.add(j.id));
            copy.keys.clear();
        }
        // Markeringen som da ændringen blev lavet
        const exists = new Set(reg.jobs.map(j => j.id));
        for (const v of views) {
            if (v === active) v.selected = new Set(s.sel.ids.filter(id => exists.has(id)));
            else v.selected = new Set([...v.selected].filter(id => exists.has(id)));
            if (!v.selected.size && reg.jobs.length) v.selected.add(reg.jobs[0].id);
            v.anchor = v.selected.has(s.sel.anchor) ? s.sel.anchor : [...v.selected][0] ?? null;
            renderView(v);
        }
        setDirty();
        renderJobList();
        updateRowSelection();
        broadcast();
        refreshTool('Noter');
        refreshTool('Grupper');
    }
    function flashField(key) {
        const ref = active?.fieldRefs.get(key);
        if (!ref) return;
        ref.wrap.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        ref.wrap.classList.add('flash');
        setTimeout(() => ref.wrap.classList.remove('flash'), 700);
    }

    // Rækkefølge (flyt eller sortér)
    const orderOf = () => reg.jobs.map(j => j.id);
    function setOrder(ids) {
        const byId = new Map(reg.jobs.map(j => [j.id, j]));
        const known = new Set(ids);
        // Registreringer der er oprettet efter trinnet blev gemt, beholdes (sidst i listen)
        reg.jobs = [...ids.map(id => byId.get(id)).filter(Boolean), ...reg.jobs.filter(j => !known.has(j.id))];
        setDirty();
        renderJobList();
    }

    // ------------------------------------------------------------ Sortér registreringsjobs
    const SORTS = [
        ['name-asc', 'Navn (stigende)'],
        ['name-desc', 'Navn (faldende)'],
        ['id-asc', 'ID (stigende)'],
        ['id-desc', 'ID (faldende)'],
        ['modified', 'Sidst ændret'],
        ['opened', 'Sidst åbnet'],
        ['fields', 'Efter felt …'],
    ];
    const cmpText = (a, b) => String(a).localeCompare(String(b), 'da', { numeric: true, sensitivity: 'base' });
    let removeSortOutside = null;
    function closeSortMenu() {
        sortMenu.hidden = true;
        sortBtn.setAttribute('aria-expanded', 'false');
        removeSortOutside?.();
        removeSortOutside = null;
    }
    cleanups.push(() => removeSortOutside?.());
    function toggleSortMenu(showFields = false) {
        if (!sortMenu.hidden && !showFields) return closeSortMenu();
        if (showFields) {
            const chosen = new Set();
            const checks = templateSections().flatMap(sec =>
                sec.fields
                    .filter(f => !f.auto)
                    .map(f =>
                        h(
                            'label',
                            { class: 'sort-check' },
                            h('input', { type: 'checkbox', value: f.key, onchange: e => (e.target.checked ? chosen.add(f.key) : chosen.delete(f.key)) }),
                            ` ${f.label}`,
                        ),
                    ),
            );
            sortMenu.replaceChildren(
                h('div', { class: 'sort-title' }, 'Sortér efter felt'),
                h('p', { class: 'sort-help' }, 'Vælg et eller flere felter. Registreringer med samme værdi kommer efter hinanden; registreringer uden værdi i felterne kommer sidst. Ellers sorteres der efter ID.'),
                h('div', { class: 'sort-checks' }, checks),
                h(
                    'div',
                    { class: 'sort-actions' },
                    h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => toggleSortMenu(false) }, 'Tilbage'),
                    h(
                        'button',
                        {
                            type: 'button',
                            class: 'btn btn-primary',
                            onclick: () => {
                                if (!chosen.size) return toast('Vælg mindst ét felt');
                                const keys = templateSections().flatMap(s => s.fields.map(f => f.key)).filter(k => chosen.has(k));
                                sortJobs('fields', keys);
                            },
                        },
                        'Sortér',
                    ),
                ),
            );
            sortMenu.querySelector('input')?.focus();
        } else {
            sortMenu.replaceChildren(
                ...SORTS.map(([id, label]) =>
                    h('button', { type: 'button', role: 'menuitem', class: 'sort-item', 'data-sort': id, onclick: () => (id === 'fields' ? toggleSortMenu(true) : sortJobs(id)) }, label),
                ),
            );
        }
        sortMenu.hidden = false;
        sortBtn.setAttribute('aria-expanded', 'true');
        if (!removeSortOutside) removeSortOutside = onOutsideClick([sortMenu, sortBtn], closeSortMenu);
    }
    function sortJobs(kind, keys = []) {
        const byId = (a, b) => a.id - b.id;
        const filled = v => v != null && String(v).trim() !== '';
        const cmp = {
            'name-asc': (a, b) => cmpText(a.name, b.name) || byId(a, b),
            'name-desc': (a, b) => cmpText(b.name, a.name) || byId(a, b),
            'id-asc': byId,
            'id-desc': (a, b) => b.id - a.id,
            modified: (a, b) => (b.modifiedAt || 0) - (a.modifiedAt || 0) || byId(a, b),
            opened: (a, b) => (b.openedAt || 0) - (a.openedAt || 0) || byId(a, b),
            fields: (a, b) => {
                // Jobs der har en værdi i et af felterne først
                const ha = keys.some(k => filled(a.fields[k]));
                const hb = keys.some(k => filled(b.fields[k]));
                if (ha !== hb) return ha ? -1 : 1;
                for (const k of keys) {
                    const va = a.fields[k];
                    const vb = b.fields[k];
                    if (filled(va) !== filled(vb)) return filled(va) ? -1 : 1;
                    const c = filled(va) ? cmpText(va, vb) : 0;
                    if (c) return c;
                }
                return byId(a, b);
            },
        }[kind];
        const before = orderOf();
        const after = [...reg.jobs].sort(cmp).map(j => j.id);
        closeSortMenu();
        const label = kind === 'fields' ? `felt: ${keys.map(k => fieldDef(k).label).join(', ')}` : SORTS.find(s => s[0] === kind)[1].toLowerCase();
        if (sameIds(before, after)) return toast(`Rækkefølgen er allerede sorteret efter ${label}`);
        recordList('order', `sortering efter ${label}`, () => setOrder(after));
        toast(`Sorteret efter ${label}`);
    }

    // ------------------------------------------------------------ Skemaer (venstre)
    const area = h('div', { class: 'skema-area' });
    const dropZone = h('div', { class: 'drop-zone', hidden: true }, h('span', {}, 'Slip for at åbne registreringen i et nyt skema'));
    const paneSplit = h('div', {
        class: 'pane-split',
        role: 'separator',
        tabindex: '0',
        'aria-label': 'Træk for at ændre størrelsen på de to skemaer',
        title: 'Træk for at ændre størrelsen',
    });

    let viewCount = 0;
    function createView(ids) {
        const n = viewCount++;
        const v = {
            prefix: n ? `f${n + 1}` : 'f', // unikke id'er på felterne i hvert skema
            selected: new Set(ids),
            anchor: ids.length ? ids[ids.length - 1] : null, // udgangspunkt for Ctrl-klik og "aktuelt job"
            collapsed: ui.headerCollapsed,
            activeField: null,
            fieldRefs: new Map(),
            lastEdit: 0, // hvornår der sidst blev skrevet i skemaet (vindue-baseret gui)
            win: null,
        };
        v.sticky = h('div', { class: 'sticky-summary' });
        v.form = h('div', { class: 'skema-form' });
        v.pane = h('section', { class: 'skema-pane', 'aria-label': 'Registreringsskema' }, v.sticky, v.form);
        v.closeBtn = h('button', {
            type: 'button',
            class: 'pane-close',
            title: 'Luk dette skema',
            'aria-label': 'Luk dette skema',
            html: icons.close,
            onclick: e => {
                e.stopPropagation();
                closeView(v);
            },
        });
        v.el = h('div', { class: 'pane-wrap' }, v.pane, v.closeBtn);
        v.pane.addEventListener('scroll', () => syncScroll(v), { passive: true });
        v.el.addEventListener('pointerdown', () => activate(v), true);
        v.el.addEventListener('focusin', () => activate(v));
        v.jobs = () => reg.jobs.filter(j => v.selected.has(j.id));
        // Det job man "står på": det eneste valgte – eller det sidst klikkede af de valgte.
        v.current = () => {
            const js = v.jobs();
            if (js.length === 1) return js[0];
            return js.find(j => j.id === v.anchor) || null;
        };
        return v;
    }

    // Er der ikke plads til to skemaer side om side, står de over hinanden.
    const isVertical = () => area.classList.contains('vertical');
    const ro = new ResizeObserver(() => area.classList.toggle('vertical', area.clientWidth < SPLIT_MIN * 2 + 1));
    ro.observe(area);
    cleanups.push(() => ro.disconnect());

    function layout() {
        if (ui.windowed) return layoutWindows();
        const split = views.length > 1;
        area.replaceChildren(...(split ? [views[0].el, paneSplit, views[1].el] : [views[0].el]), dropZone);
        area.classList.toggle('split', split);
        area.style.setProperty('--split', pct(ui.split));
        views.forEach(v => v.el.classList.toggle('active', v === active));
    }

    function activate(v) {
        if (ui.windowed && v.win) wm?.activate(v.win);
        if (active === v) return;
        active = v;
        views.forEach(x => x.el.classList.toggle('active', x === v));
        updateRowSelection();
        markActiveNavField();
        broadcast();
        refreshTool('Noter');
    }

    /** Åbn et job i et skema ved siden af (maks. 2). Med to skemaer udskiftes målskemaet. */
    function openSplit(id, where) {
        if (views.length === 1) {
            const v = createView([id]);
            if (where === 'before') views.unshift(v);
            else views.push(v);
            active = v;
            layout();
            renderView(v);
        } else {
            const v = where;
            v.selected = new Set([id]);
            v.anchor = id;
            active = v;
            layout();
            renderView(v);
        }
        updateRowSelection();
        markActiveNavField();
        broadcast();
        refreshTool('Noter');
        refreshTool('Værktøj'); // Scroll lock kan bruges med to skemaer
        if (ui.scrollLock && views.length === 2) active.pane.scrollTop = views.find(x => x !== active).pane.scrollTop;
    }

    // Lukkes et skema, bevares ændringerne (som når man skifter job) – de gemmes med Gem.
    function closeView(v) {
        if (views.length < 2) return;
        closeSpellMenu();
        views.splice(views.indexOf(v), 1);
        if (v.win) {
            v.win.remove();
            v.win = null;
        }
        active = views[views.length - 1];
        if (ui.windowed && active.win) wm.activate(active.win);
        layout();
        updateRowSelection();
        markActiveNavField();
        broadcast();
        refreshTool('Noter');
        refreshTool('Værktøj');
    }

    function renderView(v) {
        renderSticky(v);
        renderForm(v);
    }

    function renderSticky(v) {
        const jobs = v.jobs();
        v.sticky.classList.toggle('collapsed', v.collapsed);
        v.win?.setTitle(jobs.length === 1 ? `${jobs[0].name} · ${jobs[0].id}` : jobs.length ? `${jobs.length} registreringer` : 'Skema');
        if (!jobs.length) {
            v.sticky.replaceChildren(h('div', { class: 'sticky-text' }, h('div', { class: 'sticky-name muted' }, 'Ingen registrering valgt')));
            return;
        }
        const name = jobs.length === 1 ? jobs[0].name : `${jobs.length} registreringer valgt`;
        const ids = jobs.map(j => j.id);
        const idText = ids.length > 12 ? `${ids.slice(0, 12).join(', ')} …` : ids.join(', ');
        const collapseBtn = h('button', {
            type: 'button',
            class: 'sticky-toggle',
            'aria-label': v.collapsed ? 'Fold oversigten ud' : 'Fold oversigten sammen',
            'aria-expanded': String(!v.collapsed),
            html: v.collapsed ? icons.chevronDown : icons.chevronUp,
            onclick: () => {
                v.collapsed = !v.collapsed;
                ui.headerCollapsed = v.collapsed;
                renderSticky(v);
            },
        });
        if (v.collapsed) {
            v.sticky.replaceChildren(collapseBtn, h('div', { class: 'sticky-name' }, name));
        } else {
            const preview = previewEl(v.current());
            v.sticky.replaceChildren(
                h('div', { class: 'sticky-text' }, h('h1', { class: 'sticky-name' }, name), h('div', { class: 'sticky-id' }, idText), collapseBtn),
                ...(preview ? [preview] : []),
            );
        }
    }

    // "Filvisning": vises kun når jobbet har en fil – og kun selve filen (ingen grå boks).
    function previewEl(job) {
        const file = job?.file;
        if (!file) return null;
        const thumb =
            file.type === 'image'
                ? h('img', { src: file.src, alt: job.name, draggable: 'false' })
                : h('div', { class: 'text-page', 'aria-hidden': 'true' }, file.text);
        return h(
            'button',
            {
                type: 'button',
                class: 'file-preview' + (file.type === 'image' ? ' is-image' : ' is-doc'),
                title: 'Klik for at se filen forstørret',
                'aria-label': `Vis filen forstørret: ${job.name}`,
                onclick: () => openViewer(job),
            },
            thumb,
            h('span', { class: 'preview-zoom', 'aria-hidden': 'true', html: icons.search }),
        );
    }

    function openViewer(job) {
        const prevFocus = document.activeElement;
        const done = () => {
            overlay.remove();
            document.removeEventListener('keydown', onKey, true);
            prevFocus?.focus?.();
        };
        const onKey = e => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                done();
            }
        };
        const content = fileStage(job.file, job.name);
        const winBtn = h('button', {
            type: 'button',
            class: 'viewer-btn viewer-window',
            title: 'Åbn filen i et nyt vindue (følger den registrering du står på)',
            'aria-label': 'Åbn filen i et nyt vindue',
            html: icons.external,
            onclick: () => {
                openFileWindow();
                done();
            },
        });
        const closeBtn = h('button', { type: 'button', class: 'viewer-btn viewer-close', title: 'Luk', 'aria-label': 'Luk forstørret visning', html: icons.close, onclick: done });
        const overlay = h(
            'div',
            {
                class: 'viewer-overlay',
                role: 'dialog',
                'aria-modal': 'true',
                'aria-label': `Filvisning: ${job.name}`,
                onclick: e => e.target === overlay && done(),
            },
            h('div', { class: 'viewer-bar' }, h('div', { class: 'viewer-title' }, h('strong', {}, job.name), h('span', {}, ` · ${job.id}`)), winBtn, closeBtn),
            content,
        );
        content.addEventListener('click', e => e.target === content && done());
        document.body.append(overlay);
        document.addEventListener('keydown', onKey, true);
        closeBtn.focus();
    }

    // ------------------------------------------------------------ Filvisning i nyt vindue
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel(FILE_CHANNEL) : null;
    function broadcast() {
        const job = active?.current();
        channel?.postMessage({ type: 'job', job: job ? { regKey: reg.key, id: job.id, name: job.name, file: job.file || null } : null });
    }
    channel?.addEventListener('message', e => e.data?.type === 'hello' && broadcast());
    cleanups.push(() => {
        channel?.postMessage({ type: 'job', job: null });
        channel?.close();
    });
    function openFileWindow() {
        const w = window.open('/filvisning.html', 'sam-filvisning', 'popup,width=960,height=760');
        if (!w) toast('Browseren blokerede vinduet – tillad pop op-vinduer for siden.');
        else w.focus();
    }

    // ------------------------------------------------------------ Felter
    function valueFor(v, key) {
        const vals = v.jobs().map(j => j.fields[key] ?? '');
        const mixed = vals.some(x => x !== vals[0]);
        return { value: mixed ? '' : vals[0] ?? '', mixed };
    }

    function autosize(el) {
        if (el.tagName !== 'TEXTAREA') return;
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight + 2}px`;
    }

    // Obligatoriske felter er røde, indtil de er udfyldt (i alle de valgte jobs).
    const isFilled = (v, key) => {
        const jobs = v.jobs();
        return jobs.length > 0 && jobs.every(j => String(j.fields[key] ?? '').trim() !== '');
    };

    /** Opdatér et felt i et skema når værdien er ændret et andet sted (eller ved fortryd). */
    function refreshField(v, key, { force = false } = {}) {
        const ref = v.fieldRefs.get(key);
        if (!ref) return;
        if (!force && (document.activeElement === ref.input || ref.control.contains(document.activeElement))) return;
        const f = ref.f;
        const { value, mixed } = valueFor(v, key);
        ref.input.value = value;
        ref.input.placeholder = mixed ? MIXED : f.placeholder || '';
        ref.wrap.classList.toggle('mixed', mixed);
        ref.wrap.classList.toggle('filled', isFilled(v, key));
        autosize(ref.input);
        ref.control.spellRender?.();
        ref.control.dateRender?.(mixed);
        ref.control.render?.(mixed);
    }

    // Forskellige værdier i de valgte registreringer (meget lysegrå tekst)
    const MIXED = 'forskellig …';

    // ------------------------------------------------------------ Clips (noter til felter, image 7)
    function renderClips(v, key) {
        const ref = v.fieldRefs.get(key);
        if (!ref) return;
        const notes = fieldNotesFor(reg, [...v.selected], key).filter(n => !noteIsEmpty(n.html) || n.id === pendingNoteId);
        ref.clips.replaceChildren(
            ...notes.map((n, i) =>
                h(
                    'button',
                    {
                        type: 'button',
                        class: 'field-clip',
                        title: `Vis note ${i + 1} til ${ref.f.label}`,
                        'aria-label': `Vis note ${i + 1} til ${ref.f.label}`,
                        onclick: e => {
                            e.stopPropagation();
                            showFieldNote(n.id);
                        },
                    },
                    h('img', { src: '/img/icons/clip_icon_half.svg', alt: '' }),
                ),
            ),
        );
        ref.wrap.classList.toggle('has-clips', notes.length > 0);
    }
    function updateAllClips() {
        for (const v of views) for (const key of v.fieldRefs.keys()) renderClips(v, key);
        updateNoteMarks();
    }

    // Tre prikker i højre side af feltet: menu med "Tilføj note"
    let fieldMenu = null;
    let removeFieldMenu = null;
    function closeFieldMenu() {
        fieldMenu?.remove();
        fieldMenu = null;
        removeFieldMenu?.();
        removeFieldMenu = null;
        document.querySelectorAll('.field-dots[aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
    }
    cleanups.push(closeFieldMenu);
    function openFieldMenu(v, f, btn) {
        if (fieldMenu && btn.getAttribute('aria-expanded') === 'true') return closeFieldMenu();
        closeFieldMenu();
        const r = btn.getBoundingClientRect();
        fieldMenu = h(
            'div',
            { class: 'field-menu', role: 'menu', 'aria-label': `Muligheder for ${f.label}` },
            h(
                'button',
                {
                    type: 'button',
                    role: 'menuitem',
                    onclick: () => {
                        closeFieldMenu();
                        addNoteToField(v, f.key);
                    },
                },
                h('img', { src: '/img/icons/clip_icon_half.svg', alt: '', class: 'field-menu-icon' }),
                'Tilføj note',
            ),
            // Skjul felt – ikke muligt for obligatoriske felter
            h(
                'button',
                {
                    type: 'button',
                    role: 'menuitem',
                    class: 'field-hide',
                    disabled: f.required || f.hidden,
                    title: f.required ? 'Obligatoriske felter kan ikke skjules' : f.hidden ? 'Feltet er allerede skjult' : null,
                    onclick: () => {
                        closeFieldMenu();
                        hideField(f.key);
                    },
                },
                h('span', { class: 'icon', html: icons.eyeOff }),
                'Skjul felt',
            ),
        );
        document.body.append(fieldMenu);
        const mw = fieldMenu.offsetWidth;
        fieldMenu.style.left = `${Math.max(8, Math.min(r.right - mw, innerWidth - mw - 8))}px`;
        fieldMenu.style.top = `${r.bottom + 4 + fieldMenu.offsetHeight > innerHeight ? r.top - fieldMenu.offsetHeight - 4 : r.bottom + 4}px`;
        btn.setAttribute('aria-expanded', 'true');
        fieldMenu.querySelector('button').focus();
        fieldMenu.addEventListener('keydown', e => {
            const items = [...fieldMenu.querySelectorAll('button:not(:disabled)')];
            const i = items.indexOf(document.activeElement);
            if (e.key === 'Escape') {
                closeFieldMenu();
                btn.focus();
            } else if (e.key === 'ArrowDown') (e.preventDefault(), items[(i + 1) % items.length]?.focus());
            else if (e.key === 'ArrowUp') (e.preventDefault(), items[(i - 1 + items.length) % items.length]?.focus());
        });
        removeFieldMenu = onOutsideClick([fieldMenu, btn], closeFieldMenu);
        // Menuen følger ikke med når skemaet rulles – den lukkes (en rulning der allerede
        // er i gang, fx fordi feltet lige er rullet frem, tæller ikke)
        const onScroll = () => closeFieldMenu();
        const t = setTimeout(() => document.addEventListener('scroll', onScroll, { capture: true, once: true }), 150);
        const prev = removeFieldMenu;
        removeFieldMenu = () => {
            prev();
            clearTimeout(t);
            document.removeEventListener('scroll', onScroll, { capture: true });
        };
    }

    // "Tilføj note": en ny note til feltet, og Noter åbnes så man kan skrive med det samme
    let pendingNoteId = null;
    function addNoteToField(v, key) {
        const ids = [...v.selected];
        if (!ids.length) return toast('Vælg en registrering først');
        activate(v);
        const note = addFieldNote(reg, key, ids);
        pendingNoteId = note.id;
        renderClips(v, key);
        selectTool('Noter', { focusNoteId: note.id });
    }
    function showFieldNote(id) {
        if (groupOf('Noter').tool !== 'Noter') selectTool('Noter');
        else if (ui.windowed && groupOf('Noter').win) wm?.activate(groupOf('Noter').win);
        requestAnimationFrame(() => notesEl?.showNote?.(id));
    }

    // ------------------------------------------------------------ Skabeloner og skjulte felter
    // Skabelonen (Indstillinger › Skabeloner) bestemmer afsnit og rækkefølge. Hvilke
    // felter der er skjult, huskes pr. registrering: man kan skjule felter med de tre
    // prikker, vise dem igen med plusset i headeren, og lægge en gemt skabelon på.
    // Et skjult felt beholder sin tekst – det vises bare ikke.
    const fieldLayout = (() => {
        const saved = loadLayout(user.id, regKey);
        const tpl = templateById(user.id, saved?.templateId);
        return { templateId: tpl.id, hidden: saved ? saved.hidden : hiddenKeys(tpl) };
    })();
    let template = templateById(user.id, fieldLayout.templateId);
    const templateSections = () => resolveSections(template, fieldLayout.hidden);
    const hiddenFields = () => templateSections().flatMap(s => s.fields.filter(f => f.hidden));
    const storeLayout = () => saveLayout(user.id, regKey, fieldLayout);

    function rerenderForms() {
        closeFieldMenu();
        views.forEach(renderForm);
        refreshTool('Navigation');
        refreshTool('Værktøj');
        updateUnhideBtn();
    }

    function hideField(key) {
        const f = fieldDef(key);
        if (!f || f.required) return toast('Obligatoriske felter kan ikke skjules');
        fieldLayout.hidden.add(key);
        storeLayout();
        rerenderForms();
        toast(`${f.label} er skjult – tryk på plusset i headeren for at vise feltet igen`);
    }
    function unhideFields(keys) {
        keys.forEach(k => fieldLayout.hidden.delete(k));
        storeLayout();
        rerenderForms();
        if (keys.length === 1) requestAnimationFrame(() => scrollToField(keys[0]));
        toast(keys.length === 1 ? `${fieldDef(keys[0]).label} vises igen` : `${keys.length} felter vises igen`);
    }

    function updateUnhideBtn() {
        const n = hiddenFields().length;
        unhideBtn.disabled = !n;
        unhideBtn.title = n ? `Vis skjulte felter igen (${n} skjult)` : 'Der er ingen skjulte felter';
        unhideBtn.setAttribute('aria-label', unhideBtn.title);
        unhideBtn.classList.toggle('has-hidden', n > 0);
        if (!n) closeHeadDrops();
    }

    // Rullelisterne i headeren (plus og Tilføj skabelon)
    let removeHeadDrop = null;
    function closeHeadDrops() {
        for (const [m, b] of [
            [unhideMenu, unhideBtn],
            [tplMenu, addTplBtn],
        ]) {
            m.hidden = true;
            b.setAttribute('aria-expanded', 'false');
        }
        removeHeadDrop?.();
        removeHeadDrop = null;
    }
    cleanups.push(() => removeHeadDrop?.());
    function openHeadDrop(menu, btn) {
        closeHeadDrops();
        menu.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        // Menuen må ikke gå ud over siden
        menu.style.left = '0px';
        const r = menu.getBoundingClientRect();
        if (r.right > innerWidth - 8) menu.style.left = `${innerWidth - 8 - r.right}px`;
        removeHeadDrop = onOutsideClick([menu, btn], closeHeadDrops);
        menu.querySelector('button:not(:disabled)')?.focus();
        menu.onkeydown = e => {
            const items = [...menu.querySelectorAll('button:not(:disabled)')];
            const i = items.indexOf(document.activeElement);
            if (e.key === 'Escape') {
                closeHeadDrops();
                btn.focus();
            } else if (e.key === 'ArrowDown') (e.preventDefault(), items[(i + 1) % items.length]?.focus());
            else if (e.key === 'ArrowUp') (e.preventDefault(), items[(i - 1 + items.length) % items.length]?.focus());
        };
    }

    function toggleUnhideMenu() {
        if (!unhideMenu.hidden) return closeHeadDrops();
        const secs = templateSections()
            .map(s => ({ ...s, fields: s.fields.filter(f => f.hidden) }))
            .filter(s => s.fields.length);
        const all = secs.flatMap(s => s.fields.map(f => f.key));
        unhideMenu.replaceChildren(
            h('button', { type: 'button', role: 'menuitem', class: 'drop-item drop-all', onclick: () => (closeHeadDrops(), unhideFields(all)) }, `Vis alle skjulte felter (${all.length})`),
            ...secs.map(s =>
                h(
                    'div',
                    { class: 'drop-group', role: 'group', 'aria-label': s.title },
                    h('div', { class: 'drop-group-title' }, s.title),
                    s.fields.map(f =>
                        h(
                            'button',
                            { type: 'button', role: 'menuitem', class: 'drop-item', 'data-key': f.key, onclick: () => (closeHeadDrops(), unhideFields([f.key])) },
                            h('span', { class: 'icon', html: icons.plus }),
                            f.label,
                            fieldLayout.hidden.has(f.key) && views.some(v => v.jobs().some(j => String(j.fields[f.key] ?? '').trim())) ? h('span', { class: 'drop-note' }, ' · har tekst') : null,
                        ),
                    ),
                ),
            ),
        );
        openHeadDrop(unhideMenu, unhideBtn);
    }

    // Gem skabelon: de felter der er skjult nu, gemmes som en ny skabelon
    async function saveAsTemplate() {
        closeHeadDrops();
        const n = hiddenFields().length;
        const name = await dialog({
            kind: 'prompt',
            title: 'Gem skabelon',
            text: n
                ? `Skabelonen husker, hvilke felter der er skjult (${n}). Den kan bagefter lægges på alle registreringsskemaer under “Tilføj skabelon”.`
                : 'Der er ingen skjulte felter lige nu – skabelonen viser alle felter. Den kan lægges på alle registreringsskemaer under “Tilføj skabelon”.',
            label: 'Navn på skabelonen',
            placeholder: 'Navn på skabelonen',
            ok: 'Gem',
        });
        if (!name) return;
        if (loadTemplates(user.id).templates.some(t => t.name.toLocaleLowerCase('da') === name.toLocaleLowerCase('da'))) {
            await dialog({ title: 'Navnet er i brug', text: `Der findes allerede en skabelon med navnet “${name}”. Vælg et andet navn.`, warning: true });
            return saveAsTemplate();
        }
        const tpl = addTemplate(user.id, { name, base: template, hidden: fieldLayout.hidden });
        template = tpl;
        fieldLayout.templateId = tpl.id;
        storeLayout();
        toast(`Skabelonen “${name}” er gemt – den findes under “Tilføj skabelon”`);
    }

    // Tilføj skabelon: skemaet skjuler de felter, skabelonen angiver
    function toggleTplMenu() {
        if (!tplMenu.hidden) return closeHeadDrops();
        const { templates } = loadTemplates(user.id);
        tplMenu.replaceChildren(
            h('div', { class: 'drop-group-title' }, 'Gemte skabeloner'),
            ...templates.map(t => {
                const n = hiddenKeys(t).size;
                return h(
                    'div',
                    { class: 'drop-row' + (t.id === fieldLayout.templateId ? ' current' : '') },
                    h(
                        'button',
                        { type: 'button', role: 'menuitem', class: 'drop-item tpl-apply', 'data-id': t.id, onclick: () => applyTemplate(t) },
                        h('span', { class: 'drop-name' }, t.name),
                        h('span', { class: 'drop-note' }, n ? ` · ${n} skjulte felter` : ' · alle felter'),
                    ),
                    t.builtin
                        ? null
                        : h('button', {
                              type: 'button',
                              role: 'menuitem',
                              class: 'drop-del',
                              title: `Slet skabelonen “${t.name}”`,
                              'aria-label': `Slet skabelonen ${t.name}`,
                              html: icons.trash,
                              onclick: () => removeTemplate(t),
                          }),
                );
            }),
            templates.length < 2 ? h('p', { class: 'drop-empty' }, 'Gem en skabelon med “Gem skabelon”.') : null,
        );
        openHeadDrop(tplMenu, addTplBtn);
    }
    function applyTemplate(t) {
        closeHeadDrops();
        template = templateById(user.id, t.id);
        fieldLayout.templateId = template.id;
        fieldLayout.hidden = hiddenKeys(template);
        storeLayout();
        rerenderForms();
        const n = fieldLayout.hidden.size;
        toast(`Skabelonen “${t.name}” er lagt på${n ? ` – ${n} felter er skjult` : ''}`);
    }
    async function removeTemplate(t) {
        closeHeadDrops();
        const ok = await dialog({ kind: 'confirm', title: 'Slet skabelon?', text: `Skabelonen “${t.name}” slettes. Felter der er skjult i skemaet, forbliver skjult.`, ok: 'Slet', warning: true });
        if (!ok) return;
        deleteTemplate(user.id, t.id);
        if (fieldLayout.templateId === t.id) {
            template = templateById(user.id, null);
            fieldLayout.templateId = template.id;
            storeLayout();
        }
        toast(`Skabelonen “${t.name}” er slettet`);
        toggleTplMenu();
    }

    function fieldEl(v, f) {
        const { value, mixed } = valueFor(v, f.key);
        const id = `${v.prefix}-${f.key}`;
        const placeholder = mixed ? MIXED : f.placeholder || '';
        let input;
        let control;
        if (f.date) {
            // Ét felt: dag-måned-år (som Datering på aarhusarkivet.dk: år 1200 til i dag)
            input = h('input', { type: 'hidden', value });
            control = dateField(input, { id, mixed, required: f.required });
            // Startdato skal ligge før slutdato (Fejlhåndtering i SPEC.md)
            control.addEventListener('focusout', e => {
                // Ikke når man er på vej væk fra siden / gemmer (knapperne i headeren)
                if (e.relatedTarget?.closest?.('.skema-header, .topbar')) return;
                setTimeout(() => checkDateOrder(v, f.key));
            });
        } else if (f.multi) {
            // Flere indtastninger i ét felt – hver i sin egen grå boks med et plus til højre (image 11)
            input = h('input', { type: 'hidden', value });
            control = multiField(input, {
                id,
                label: f.label,
                adder: f.categories ? { kind: 'category', groups: f.categories } : { kind: 'entity', types: f.entity, priority: () => usedEntities(f) },
                onOp: op => multiOp(v, f, op),
            });
            control.render(mixed);
        } else if (f.entity) {
            // Rulleliste med entiteterne til feltet (også dem der oprettes under Opret entitet)
            input = h('input', { type: 'hidden', value });
            control = entityInput(input, { types: f.entity, id, label: f.label, placeholder: f.placeholder || '', priority: () => usedEntities(f) });
            control.render(mixed);
        } else if (f.categories) {
            // Kategori-rulleliste i to kolonner (image 8, 9 og 10)
            input = h('input', { type: 'hidden', value });
            control = categoryDrop(input, f.categories, { id, label: f.label, placeholder: `${f.label} …` });
            control.render(mixed);
        } else if (f.options) {
            // Kun de præcise valgmuligheder kan gemmes; der kan skrives for at søge
            input = h('input', { type: 'hidden', value });
            const visible = h('input', { id, type: 'text', placeholder, spellcheck: 'false' });
            control = combobox(visible, f.options, { label: f.label, hidden: input, placeholder: f.placeholder || '' });
            control.render(mixed);
        } else {
            input = h('textarea', { id, rows: 1, value, placeholder });
            if (!f.multiline) input.addEventListener('keydown', e => e.key === 'Enter' && e.preventDefault());
            if (f.auto) {
                input.spellcheck = false;
                control = input;
            } else {
                control = spellField(input);
            }
        }
        if (f.auto) {
            input.readOnly = true;
            input.tabIndex = -1;
        }
        const visibleInput = input.type === 'hidden' ? control.querySelector('input:not([type=hidden]), .chip-add') : input;
        if (f.required && !f.date) visibleInput?.setAttribute('aria-required', 'true');

        const dots = h('button', {
            type: 'button',
            class: 'field-dots',
            title: 'Flere muligheder',
            'aria-label': `Flere muligheder for ${f.label}`,
            'aria-haspopup': 'menu',
            'aria-expanded': 'false',
            html: icons.dots,
            onclick: e => {
                e.stopPropagation();
                openFieldMenu(v, f, dots);
            },
        });
        const clips = h('div', { class: 'field-clips' });
        const wrap = h(
            'div',
            {
                class: [
                    'field',
                    f.size === 'small' ? 'small' : 'large',
                    f.required && 'required',
                    f.auto && 'auto',
                    mixed && 'mixed',
                    isFilled(v, f.key) && 'filled',
                    f.hidden && 'was-hidden',
                    f.multiline && 'multiline',
                    copy.keys.has(f.key) && 'copy-pick',
                ]
                    .filter(Boolean)
                    .join(' '),
                'data-key': f.key,
            },
            h('label', { for: id }, f.label, f.hidden ? h('span', { class: 'hidden-note' }, ' (skjult)') : null),
            h('div', { class: 'field-box' }, control, clips, dots),
        );

        // Tooltip: holdes musen over feltet i 2 sekunder, vises en mørkegrå boks under
        // feltet med en kort beskrivelse. Den forsvinder, når musen fjernes.
        if (f.help) {
            const tip = h('div', { class: 'field-tip', role: 'tooltip', id: `${id}-tip` }, f.help);
            let tipTimer = 0;
            const hideTip = () => {
                clearTimeout(tipTimer);
                tip.remove();
                visibleInput?.removeAttribute('aria-describedby');
            };
            wrap.addEventListener('pointerenter', e => {
                if (e.pointerType === 'touch') return;
                clearTimeout(tipTimer);
                tipTimer = setTimeout(() => {
                    if (!wrap.isConnected) return;
                    wrap.append(tip);
                    visibleInput?.setAttribute('aria-describedby', `${id}-tip`);
                }, 2000);
            });
            wrap.addEventListener('pointerleave', hideTip);
        }

        // Kopiér felter: i kopi-tilstand (Værktøj) eller med Ctrl nede vælges feltet i stedet for at redigere det
        wrap.addEventListener(
            'pointerdown',
            e => {
                if (e.button !== 0 || e.target.closest('.field-dots, .field-clip')) return;
                if (!copy.mode && !(e.ctrlKey || e.metaKey)) return;
                if (f.auto) return toast('Felter der udfyldes af systemet, kan ikke kopieres');
                e.preventDefault();
                e.stopPropagation();
                toggleCopyField(v, f);
            },
            true,
        );
        wrap.addEventListener('click', e => (copy.mode || e.ctrlKey || e.metaKey) && !e.target.closest('.field-dots, .field-clip') && e.preventDefault(), true);

        input.addEventListener('input', () => {
            v.lastEdit = Date.now();
            const ids = new Set();
            const jobs = v.jobs();
            const before = new Map(jobs.map(j => [j.id, j.fields[f.key] ?? '']));
            const now = Date.now();
            for (const j of jobs) {
                j.fields[f.key] = input.value;
                j.modifiedAt = now;
                changedJobs.add(j.id);
                ids.add(j.id);
            }
            recordField(f, jobs.map(j => j.id), before, input.value);
            if (wrap.classList.contains('mixed')) {
                wrap.classList.remove('mixed');
                input.placeholder = f.placeholder || '';
            }
            wrap.classList.toggle('filled', isFilled(v, f.key));
            autosize(input);
            if (f.date) updateDateOrderMarks(v);
            setDirty(true);
            // Det andet skema viser måske de samme jobs.
            for (const o of views) if (o !== v && [...o.selected].some(x => ids.has(x))) refreshField(o, f.key);
        });
        wrap.addEventListener('focusin', () => {
            v.activeField = f.key;
            markActiveNavField();
        });
        wrap.addEventListener('focusout', closeFieldEntry); // næste ændring bliver et nyt fortryd-trin
        v.fieldRefs.set(f.key, { wrap, input, control, f, clips });
        renderClips(v, f.key);
        return wrap;
    }

    // Entiteter der allerede er brugt i registreringen (de foreslås først)
    function usedEntities(f) {
        const types = new Set(f.entity || []);
        const keys = templateSections()
            .flatMap(s => s.fields)
            .filter(x => x.entity?.some(t => types.has(t)))
            .map(x => x.key);
        const out = new Set();
        for (const j of reg.jobs) for (const k of keys) splitMulti(j.fields[k]).forEach(n => out.add(n));
        return [...out];
    }

    // Tilføj / fjern en indtastning i et felt med flere indtastninger. Med flere
    // registreringer markeret, tilføjes indtastningen til hver af dem.
    function multiOp(v, f, op) {
        const jobs = v.jobs();
        if (!jobs.length) return;
        const fold = s => s.toLocaleLowerCase('da');
        const now = Date.now();
        const before = new Map(jobs.map(j => [j.id, j.fields[f.key] ?? '']));
        const afterMap = new Map();
        for (const j of jobs) {
            let list = splitMulti(j.fields[f.key]);
            if (op.add && !list.some(x => fold(x) === fold(op.add))) list.push(op.add);
            if (op.remove) list = list.filter(x => x !== op.remove);
            const val = list.join(MULTI_SEP);
            j.fields[f.key] = val;
            afterMap.set(j.id, val);
            j.modifiedAt = now;
            changedJobs.add(j.id);
        }
        pushHistory({ changes: [{ key: f.key, ids: jobs.map(j => j.id), before, afterMap }], t: now });
        v.lastEdit = now;
        setDirty();
        for (const o of views) refreshField(o, f.key, { force: true });
    }

    // Startdato efter slutdato – eller en dato efter dags dato: pop-up med advarselsikonet
    let dateWarningOpen = false;
    async function checkDateOrder(v, key) {
        if (dateWarningOpen || destroyed || !v.fieldRefs.has(key) || document.querySelector('.modal-overlay')) return;
        const ref = v.fieldRefs.get(key);
        if (ref.control.contains(document.activeElement)) return; // stadig i feltet
        const future = v.jobs().find(j => isFutureDate(j.fields[key]));
        if (future) {
            dateWarningOpen = true;
            ref.wrap.classList.add('date-order');
            await dialog({
                title: 'Datoen må ikke ligge efter dags dato',
                text: `${ref.f.label} (${formatDisplayDate(future.fields[key])}) ligger efter dags dato${v.selected.size > 1 ? ` i ${future.name}` : ''}. Ret datoen.`,
                warning: true,
            });
            dateWarningOpen = false;
            ref.control.querySelector('input:not([type=hidden])')?.focus();
            return;
        }
        const job = v.jobs().find(j => startAfterEnd(j.fields.startdato, j.fields.slutdato));
        if (!job) return;
        dateWarningOpen = true;
        v.fieldRefs.get('startdato')?.wrap.classList.add('date-order');
        v.fieldRefs.get('slutdato')?.wrap.classList.add('date-order');
        await dialog({
            title: 'Startdato skal være før slutdato',
            text: `Startdatoen (${formatDisplayDate(job.fields.startdato)}) ligger efter slutdatoen (${formatDisplayDate(job.fields.slutdato)})${v.selected.size > 1 ? ` i ${job.name}` : ''}. Ret en af datoerne.`,
            warning: true,
        });
        dateWarningOpen = false;
        ref.control.querySelector('input:not([type=hidden])')?.focus();
    }
    function updateDateOrderMarks(v) {
        const bad = v.jobs().some(j => startAfterEnd(j.fields.startdato, j.fields.slutdato));
        for (const key of ['startdato', 'slutdato']) {
            const future = v.jobs().some(j => isFutureDate(j.fields[key]));
            v.fieldRefs.get(key)?.wrap.classList.toggle('date-order', bad || future);
        }
    }

    function renderForm(v) {
        closeSpellMenu();
        v.fieldRefs.clear();
        if (!v.selected.size) {
            v.form.replaceChildren(h('div', { class: 'form-empty' }, 'Vælg en eller flere registreringer i registreringsvinduet for at se skemaet.'));
            return;
        }
        v.form.replaceChildren(
            ...templateSections().map((sec, i) =>
                h(
                    'section',
                    { class: 'form-section', 'data-sec': sec.id, 'aria-label': sec.title },
                    i > 0 ? h('div', { class: 'section-fade', 'aria-hidden': 'true' }) : null,
                    h('h2', { class: 'section-title' }, sec.title),
                    h('div', { class: 'fields' }, sec.fields.filter(f => !f.hidden || ui.showHidden).map(f => fieldEl(v, f))),
                ),
            ),
        );
        requestAnimationFrame(() => v.form.querySelectorAll('textarea').forEach(autosize));
    }

    // ------------------------------------------------------------ Registreringsjobs (højre top)
    const jobSearch = h('input', {
        type: 'search',
        class: 'jobs-search',
        placeholder: 'Søg',
        'aria-label': 'Søg i registreringer',
        oninput: e => {
            jobQuery = e.target.value;
            renderJobList();
        },
    });
    const jobList = h('ul', {
        class: 'job-list',
        role: 'listbox',
        'aria-multiselectable': 'true',
        'aria-label':
            'Registreringer. Klik vælger én, Ctrl+klik vælger flere, Shift+klik vælger alle i et interval. Træk en registrering for at flytte den, eller over på skemaet for at åbne den ved siden af. Højreklik for at slette eller duplikere.',
    });

    const headMenu = h('div', { class: 'head-menu', hidden: true });
    let removeHeadMenu = null;
    const closeHeadMenu = () => {
        headMenu.hidden = true;
        removeHeadMenu?.();
        removeHeadMenu = null;
    };
    const panelHead = h(
        'button',
        {
            type: 'button',
            class: 'panel-head',
            'aria-haspopup': 'true',
            onclick: () => {
                if (!headMenu.hidden) return closeHeadMenu();
                // "Marker alle registreringer" altid; "Fjern markering fra alle registreringer"
                // er grå (kan ikke bruges), når ingen er markeret.
                headMenu.replaceChildren(
                    h(
                        'button',
                        {
                            type: 'button',
                            onclick: () => {
                                reg.jobs.forEach(j => active.selected.add(j.id));
                                closeHeadMenu();
                                onSelectionChanged();
                            },
                        },
                        'Marker alle registreringer',
                    ),
                    h(
                        'button',
                        {
                            type: 'button',
                            disabled: !active.selected.size,
                            title: active.selected.size ? null : 'Ingen registreringer er markeret',
                            onclick: () => {
                                active.selected.clear();
                                closeHeadMenu();
                                onSelectionChanged();
                            },
                        },
                        'Fjern markering fra alle registreringer',
                    ),
                );
                headMenu.hidden = false;
                removeHeadMenu = onOutsideClick([headMenu, panelHead], closeHeadMenu);
            },
        },
        'Registreringer',
    );
    cleanups.push(() => removeHeadMenu?.());

    // Plus ved siden af overskriften: nyt registreringsskema, som først skal navngives
    const addBtn = h('button', {
        type: 'button',
        class: 'panel-add',
        title: 'Tilføj ny registrering',
        'aria-label': 'Tilføj ny registrering',
        html: icons.plus,
        onclick: () => newRegistration(),
    });

    const visibleJobs = () => {
        const q = norm(jobQuery.trim());
        return reg.jobs.filter(j => !q || norm(j.name).includes(q) || String(j.id).includes(q));
    };

    function renderJobList() {
        const jobs = visibleJobs();
        if (!jobs.length) {
            jobList.replaceChildren(h('li', { class: 'job-empty' }, reg.jobs.length ? 'Ingen registreringer matcher.' : 'Der er ingen registreringer endnu. Tryk + for at tilføje en.'));
            return;
        }
        jobList.replaceChildren(...jobs.map(jobRow));
    }

    function updateRowSelection() {
        jobList.querySelectorAll('.job-row').forEach(li => {
            const on = active.selected.has(Number(li.dataset.id));
            li.classList.toggle('selected', on);
            li.setAttribute('aria-selected', String(on));
        });
    }

    // Klik: vælg kun dette job.
    // Ctrl+klik: tilføj/fjern jobbet fra markeringen (flere på samme tid).
    // Shift+klik: markér alle jobs mellem det sidst valgte og dette.
    function chooseJob(job, e) {
        const v = active;
        if (e.shiftKey) {
            const list = visibleJobs().some(j => j.id === v.anchor) ? visibleJobs() : reg.jobs;
            const a = list.findIndex(j => j.id === v.anchor);
            const b = list.findIndex(j => j.id === job.id);
            if (a < 0) v.selected.add(job.id);
            else for (let i = Math.min(a, b); i <= Math.max(a, b); i++) v.selected.add(list[i].id);
        } else if (e.ctrlKey || e.metaKey) {
            if (v.selected.has(job.id)) v.selected.delete(job.id);
            else v.selected.add(job.id);
            v.anchor = job.id;
        } else {
            v.selected.clear();
            v.selected.add(job.id);
            v.anchor = job.id;
        }
        onSelectionChanged();
    }

    function onSelectionChanged() {
        updateRowSelection();
        renderView(active);
        broadcast();
        refreshTool('Noter');
        noteOpened(active);
    }

    // "Sidst åbnet": huskes med det samme (uden at registreringen bliver "ikke gemt").
    function noteOpened(v) {
        const ids = [...v.selected];
        if (!ids.length) return;
        const now = Date.now();
        for (const j of reg.jobs) if (v.selected.has(j.id)) j.openedAt = now;
        markJobsOpened(reg.key, ids, now);
    }

    // ------------------------------------------------------------ Ny / slet / dupliker registrering
    function nextJobId() {
        // ID'er er unikke og stigende – også i forhold til registreringer der er slettet
        const saved = getRegistration(regKey) || original;
        const id = Math.max(0, reg.maxJobId || 0, ...reg.jobs.map(j => j.id), ...saved.jobs.map(j => j.id), saved.maxJobId || 0) + 1;
        reg.maxJobId = id;
        return id;
    }
    function autoFields() {
        const d = today();
        return { oprettelsesdato: d, oprettetAf: user.id, opdateringsdato: d, opdateretAf: user.id };
    }

    async function newRegistration() {
        const name = await dialog({
            kind: 'prompt',
            title: 'Ny registrering',
            text: 'Giv den nye registrering et navn. Skemaet åbnes derefter, så du kan udfylde det.',
            label: 'Navn på registreringen',
            placeholder: 'Navn på registreringen',
            ok: 'Opret',
        });
        if (!name) return;
        const now = Date.now();
        const job = { id: nextJobId(), name, fields: autoFields(), file: null, modifiedAt: now };
        recordList('jobs', `ny registrering “${name}”`, () => {
            reg.jobs.push(job);
            changedJobs.add(job.id);
            active.selected = new Set([job.id]);
            active.anchor = job.id;
        });
        setDirty();
        jobQuery = '';
        jobSearch.value = '';
        renderJobList();
        onSelectionChanged();
        jobList.querySelector(`.job-row[data-id="${job.id}"]`)?.scrollIntoView({ block: 'nearest' });
        toast(`Registreringen “${name}” er oprettet`);
    }

    let rowMenu = null;
    let removeRowMenu = null;
    function closeRowMenu() {
        rowMenu?.remove();
        rowMenu = null;
        removeRowMenu?.();
        removeRowMenu = null;
    }
    cleanups.push(closeRowMenu);
    function openRowMenu(x, y) {
        closeRowMenu();
        const n = active.selected.size;
        if (!n) return;
        const suffix = n > 1 ? ` (${n})` : '';
        rowMenu = h(
            'div',
            { class: 'row-menu', role: 'menu', 'aria-label': 'Registrering' },
            h('button', { type: 'button', role: 'menuitem', class: 'row-dup', onclick: () => (closeRowMenu(), duplicateSelected()) }, h('span', { class: 'icon', html: icons.copy }), `Dupliker registrering${suffix}`),
            // Med flere markeret kan de samles i en gruppe (som Ctrl+G)
            n > 1
                ? h('button', { type: 'button', role: 'menuitem', class: 'row-group', title: 'Ctrl+G', onclick: () => (closeRowMenu(), groupSelected()) }, h('span', { class: 'icon', html: icons.group }), `Gruppér registreringer${suffix}`)
                : null,
            h('button', { type: 'button', role: 'menuitem', class: 'row-del', onclick: () => (closeRowMenu(), deleteSelected()) }, h('span', { class: 'icon', html: icons.close }), `Slet registrering${suffix}`),
        );
        document.body.append(rowMenu);
        rowMenu.style.left = `${Math.max(4, Math.min(x, innerWidth - rowMenu.offsetWidth - 4))}px`;
        rowMenu.style.top = `${Math.max(4, Math.min(y, innerHeight - rowMenu.offsetHeight - 4))}px`;
        rowMenu.querySelector('button').focus();
        rowMenu.addEventListener('keydown', e => {
            const items = [...rowMenu.querySelectorAll('button')];
            const i = items.indexOf(document.activeElement);
            if (e.key === 'Escape') closeRowMenu();
            else if (e.key === 'ArrowDown') (e.preventDefault(), items[(i + 1) % items.length].focus());
            else if (e.key === 'ArrowUp') (e.preventDefault(), items[(i - 1 + items.length) % items.length].focus());
        });
        removeRowMenu = onOutsideClick([rowMenu], closeRowMenu);
    }

    const selectedInOrder = () => reg.jobs.filter(j => active.selected.has(j.id));

    function duplicateSelected() {
        const sources = selectedInOrder();
        if (!sources.length) return;
        recordList('jobs', sources.length === 1 ? `dupliker “${sources[0].name}”` : `dupliker ${sources.length} registreringer`, () => duplicateNow(sources));
    }
    function duplicateNow(sources) {
        const now = Date.now();
        const copies = [];
        for (const src of sources) {
            const copy = structuredClone(src);
            copy.id = nextJobId();
            copy.name = `${src.name} (kopi)`;
            copy.fields = { ...copy.fields, ...autoFields() };
            copy.modifiedAt = now;
            delete copy.openedAt;
            delete copy.seed;
            // Alt følger med: fælles noter, noter til felter og grupper
            for (const g of reg.noteGroups || []) if (g.jobIds.includes(src.id)) g.jobIds.push(copy.id);
            for (const n of [...(reg.fieldNotes || [])]) if (n.jobIds.includes(src.id)) addFieldNote(reg, n.key, [copy.id]).html = n.html;
            for (const g of reg.groups) if (g.jobIds.includes(src.id)) g.jobIds.push(copy.id);
            reg.jobs.splice(reg.jobs.indexOf(src) + 1 + copies.filter(c => c.srcId === src.id).length, 0, copy);
            copies.push({ srcId: src.id, copy });
            changedJobs.add(copy.id);
        }
        setDirty();
        active.selected = new Set(copies.map(c => c.copy.id));
        active.anchor = copies[copies.length - 1].copy.id;
        renderJobList();
        onSelectionChanged();
        jobList.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
        toast(copies.length === 1 ? `“${sources[0].name}” er duplikeret` : `${copies.length} registreringer er duplikeret`);
    }

    async function deleteSelected() {
        const doomed = selectedInOrder();
        if (!doomed.length) return;
        const ok = await dialog({
            kind: 'confirm',
            title: doomed.length === 1 ? 'Slet registrering?' : `Slet ${doomed.length} registreringer?`,
            text:
                (doomed.length === 1 ? `“${doomed[0].name}” (ID ${doomed[0].id}) slettes.` : `Registreringerne ${doomed.map(j => j.id).join(', ')} slettes.`) +
                ' Sletningen gemmes, når du trykker gem.',
            ok: 'Slet',
            warning: true,
        });
        if (!ok) return;
        // Kan fortrydes med Ctrl+Z; gentag (Ctrl+Y) sletter igen uden pop op
        recordList('jobs', doomed.length === 1 ? `slet “${doomed[0].name}”` : `slet ${doomed.length} registreringer`, () => deleteNow(doomed));
    }
    function deleteNow(doomed) {
        const ids = new Set(doomed.map(j => j.id));
        const lastIndex = reg.jobs.indexOf(doomed[doomed.length - 1]);
        const next = reg.jobs.slice(lastIndex + 1).find(j => !ids.has(j.id)) || [...reg.jobs.slice(0, lastIndex)].reverse().find(j => !ids.has(j.id));
        reg.jobs = reg.jobs.filter(j => !ids.has(j.id));
        for (const g of reg.noteGroups || []) g.jobIds = g.jobIds.filter(id => !ids.has(id));
        reg.noteGroups = (reg.noteGroups || []).filter(g => g.jobIds.length > 0);
        for (const n of reg.fieldNotes || []) n.jobIds = n.jobIds.filter(id => !ids.has(id));
        pruneFieldNotes(reg);
        for (const g of reg.groups) g.jobIds = g.jobIds.filter(id => !ids.has(id));
        ids.forEach(id => changedJobs.delete(id));
        copy.keys.clear();
        // Skemaer der viste de slettede registreringer
        for (const v of views) {
            ids.forEach(id => v.selected.delete(id));
            if (!v.selected.size && next) v.selected.add(next.id);
            if (!v.selected.has(v.anchor)) v.anchor = [...v.selected][0] ?? null;
            renderView(v);
        }
        setDirty(true);
        renderJobList();
        onSelectionChanged();
        toast(doomed.length === 1 ? `“${doomed[0].name}” er slettet` : `${doomed.length} registreringer er slettet`);
    }

    // Clips på registreringer med en note (egen, fælles eller til et felt)
    function updateNoteMarks() {
        jobList.querySelectorAll('.job-row').forEach(li => {
            const job = reg.jobs.find(j => j.id === Number(li.dataset.id));
            li.classList.toggle('has-note', !!job && hasNote(reg, job));
        });
    }

    function jobRow(job) {
        const nameEl = h('span', { class: 'job-name', title: 'Dobbeltklik for at omdøbe' }, job.name);
        const li = h(
            'li',
            {
                class: 'job-row' + (active.selected.has(job.id) ? ' selected' : '') + (hasNote(reg, job) ? ' has-note' : ''),
                role: 'option',
                tabindex: '0',
                'data-id': job.id,
                'aria-selected': String(active.selected.has(job.id)),
                onclick: e => {
                    if (e.target.closest('input')) return;
                    if (e.detail > 1) return; // andet klik i et dobbeltklik
                    chooseJob(job, e);
                },
                onkeydown: e => {
                    if (e.target !== li) return;
                    if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault();
                        chooseJob(job, e);
                    } else if (e.key === 'F2') startRename();
                    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.altKey) {
                        // Alt+pil flytter jobbet (tastatur-alternativ til at trække)
                        e.preventDefault();
                        const i = reg.jobs.indexOf(job);
                        const other = reg.jobs[i + (e.key === 'ArrowDown' ? 1 : -1)];
                        if (other) moveJob(job.id, other.id, e.key === 'ArrowUp');
                        jobList.querySelector(`.job-row[data-id="${job.id}"]`)?.focus();
                    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                        e.preventDefault();
                        (e.key === 'ArrowDown' ? li.nextElementSibling : li.previousElementSibling)?.focus();
                    }
                },
                onpointerdown: e => rowPointerDown(e, job, li),
                oncontextmenu: e => {
                    if (e.target.closest('input')) return;
                    e.preventDefault();
                    // Højreklik på en registrering der ikke er markeret: markér kun den
                    if (!active.selected.has(job.id)) chooseJob(job, {});
                    openRowMenu(e.clientX, e.clientY);
                },
            },
            nameEl,
            h('span', { class: 'job-id' }, job.id),
            // Ét clips uanset hvor mange noter registreringen har (image 7)
            h('span', { class: 'job-note-mark', title: 'Har en note', 'aria-label': 'Har en note', html: icons.clipWhole }),
        );
        function startRename() {
            const input = h('input', { type: 'text', class: 'job-rename', value: job.name, 'aria-label': 'Nyt navn' });
            let done = false;
            const finish = commit => {
                if (done) return;
                done = true;
                const v = input.value.trim();
                if (commit && v && v !== job.name) {
                    recordList('rename', `omdøb “${job.name}”`, () => {
                        job.name = v;
                    });
                    job.modifiedAt = Date.now();
                    changedJobs.add(job.id);
                    setDirty();
                    views.forEach(renderSticky);
                    broadcast();
                }
                nameEl.textContent = job.name;
                input.replaceWith(nameEl);
                li.focus();
            };
            input.addEventListener('keydown', e => {
                if (e.key === 'Enter') finish(true);
                if (e.key === 'Escape') finish(false);
            });
            input.addEventListener('blur', () => finish(true));
            input.addEventListener('dblclick', e => e.stopPropagation());
            nameEl.replaceWith(input);
            input.focus();
            input.select();
        }
        nameEl.addEventListener('dblclick', e => {
            e.stopPropagation();
            startRename();
        });
        return li;
    }

    // ------------------------------------------------------------ Træk jobs (rækkefølge + split screen)
    // Musemarkøren er normal, indtil man begynder at trække – så bliver den til
    // hånden der holder fast (grabbing). Trækket styres med pointer-events, så
    // markøren kan bestemmes (det kan den ikke med browserens egen træk-og-slip).
    let dragJob = null;
    let listDrop = null;
    let areaDrop = null;
    let winDropAt = null;
    let dragGhost = null;
    let dragLi = null;

    function rowPointerDown(e, job, li) {
        if (e.button !== 0 || e.target.closest('input') || e.pointerType === 'touch') return;
        const sx = e.clientX;
        const sy = e.clientY;
        let started = false;
        const move = ev => {
            if (ev.pointerId !== e.pointerId) return;
            if (!started) {
                if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
                started = true;
                startJobDrag(job, li);
            }
            ev.preventDefault();
            moveJobDrag(ev.clientX, ev.clientY);
        };
        const up = ev => {
            if (ev.pointerId !== e.pointerId) return;
            stop();
            if (!started) return;
            dropJob();
            // Et træk må ikke samtidig tælle som et klik
            const block = ev2 => {
                ev2.stopPropagation();
                ev2.preventDefault();
            };
            window.addEventListener('click', block, { capture: true, once: true });
            setTimeout(() => window.removeEventListener('click', block, { capture: true }), 0);
        };
        const key = ev => {
            if (ev.key === 'Escape' && started) {
                ev.preventDefault();
                stop();
                endJobDrag();
            }
        };
        const stop = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', cancel);
            document.removeEventListener('keydown', key, true);
        };
        const cancel = ev => {
            if (ev.pointerId !== e.pointerId) return;
            stop();
            if (started) endJobDrag();
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', cancel);
        document.addEventListener('keydown', key, true);
    }

    function startJobDrag(job, li) {
        dragJob = job.id;
        dragLi = li;
        li.classList.add('dragging');
        document.body.classList.add('dragging-job');
        getSelection()?.removeAllRanges();
        dragGhost = h('div', { class: 'drag-ghost', 'aria-hidden': 'true' }, h('span', { class: 'drag-ghost-name' }, job.name), h('span', { class: 'drag-ghost-id' }, job.id));
        document.body.append(dragGhost);
    }

    function clearListDrop() {
        jobList.querySelectorAll('.drop-before, .drop-after').forEach(x => x.classList.remove('drop-before', 'drop-after'));
        jobList.classList.remove('drop-end');
        listDrop = null;
    }

    function moveJobDrag(x, y) {
        dragGhost.style.transform = `translate(${x + 14}px, ${y + 12}px)`;
        clearListDrop();
        hideDropZone();
        winDrop.hidden = true;
        winDropAt = null;
        const target = document.elementFromPoint(x, y);
        if (!target) return;
        if (jobList.contains(target) || target === jobList) {
            // Flyt i listen: en mørkeblå streg viser hvor registreringen lander
            const lr = jobList.getBoundingClientRect();
            if (y < lr.top + 24) jobList.scrollTop -= 10;
            else if (y > lr.bottom - 24) jobList.scrollTop += 10;
            const li = target.closest('.job-row');
            if (li) {
                const r = li.getBoundingClientRect();
                const before = y < r.top + r.height / 2;
                li.classList.add(before ? 'drop-before' : 'drop-after');
                listDrop = { id: Number(li.dataset.id), before };
            } else {
                jobList.classList.add('drop-end');
                listDrop = { end: true };
            }
            return;
        }
        if (ui.windowed) {
            // Vindue baseret gui: træk registreringen ud -> nyt skema-vindue
            if (!wm || jobsWin?.el.contains(target) || !workspace.contains(target)) return;
            const ws = workspace.getBoundingClientRect();
            winDrop.hidden = false;
            winDrop.style.left = `${Math.min(x - ws.left + 12, ws.width - winDrop.offsetWidth - 4)}px`;
            winDrop.style.top = `${Math.min(y - ws.top + 12, ws.height - winDrop.offsetHeight - 4)}px`;
            winDropAt = { x: x - ws.left, y: y - ws.top };
            return;
        }
        if (!area.contains(target)) return;
        // Slip et job på skemaet -> split screen
        const a = area.getBoundingClientRect();
        if (views.length === 1) {
            const vertical = isVertical();
            const first = vertical ? y < a.top + a.height / 2 : x < a.left + a.width / 2;
            areaDrop = first ? 'before' : 'after';
            const half = vertical
                ? { left: a.left, width: a.width, top: first ? a.top : a.top + a.height / 2, height: a.height / 2 }
                : { top: a.top, height: a.height, left: first ? a.left : a.left + a.width / 2, width: a.width / 2 };
            showDropZone(half);
        } else {
            const t = views.find(v => v.el.contains(target)) || active;
            areaDrop = t;
            showDropZone(t.el.getBoundingClientRect());
        }
    }

    function dropJob() {
        const id = dragJob;
        const list = listDrop;
        const where = areaDrop;
        const at = winDropAt;
        endJobDrag();
        if (id == null) return;
        if (list) {
            if (list.end) moveJob(id, null, false);
            else moveJob(id, list.id, list.before);
        } else if (at) openJobWindow(id, at);
        else if (where) openSplit(id, where);
    }

    function endJobDrag() {
        dragJob = null;
        clearListDrop();
        dragLi?.classList.remove('dragging');
        jobList.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging'));
        dragLi = null;
        dragGhost?.remove();
        dragGhost = null;
        document.body.classList.remove('dragging-job');
        hideDropZone();
        winDrop.hidden = true;
        winDropAt = null;
    }
    cleanups.push(endJobDrag);

    /** Flyt et job i listen. ID'et ændres ikke – kun rækkefølgen. */
    function moveJob(id, targetId, before) {
        if (id === targetId) return;
        const from = reg.jobs.findIndex(j => j.id === id);
        const after = orderOf();
        const [moved] = after.splice(from, 1);
        const to = targetId == null ? after.length : after.indexOf(targetId) + (before ? 0 : 1);
        after.splice(to, 0, moved);
        if (sameIds(after, orderOf())) return;
        const job = reg.jobs[from];
        recordList('order', `flyt “${job.name}”`, () => setOrder(after));
        views.forEach(renderSticky);
    }

    // Split screen: drop-zonen viser hvor skemaet åbnes
    function showDropZone(rect) {
        const a = area.getBoundingClientRect();
        Object.assign(dropZone.style, {
            left: `${rect.left - a.left}px`,
            top: `${rect.top - a.top}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
        });
        dropZone.hidden = false;
    }
    function hideDropZone() {
        dropZone.hidden = true;
        areaDrop = null;
    }
    // ------------------------------------------------------------ Værktøjer (højre bund)
    // Værktøjerne ligger i "grupper": normalt én (værktøjsmenuen). I vindue baseret
    // gui kan de enkelte værktøjer trækkes ud i deres egne vinduer, og trækkes to
    // oven på hinanden, samles de i samme menu. Det sidste værktøj i den
    // oprindelige menu kan ikke trækkes ud.
    function makeGroup(tools, main = false) {
        const g = { tools: [...tools], tool: tools[0], main, win: null, overflow: [], cleanup: null };
        g.tabs = h('div', { class: 'tool-tabs', role: 'tablist', title: main ? 'Træk op eller ned for at ændre størrelsen' : null });
        g.body = h('div', { class: 'tool-body', role: 'tabpanel' });
        g.burgerMenu = h('div', { class: 'burger-menu', role: 'menu', hidden: true });
        g.panel = main ? null : h('section', { class: 'tools-panel tools-extra', 'aria-label': 'Værktøjer' }, g.tabs, g.body);
        g.ro = new ResizeObserver(() => fitTabs(g));
        g.ro.observe(g.tabs);
        return g;
    }
    const mainGroup = makeGroup(ALL_TOOLS, true);
    mainGroup.tool = ALL_TOOLS.includes(ui.tool) ? ui.tool : 'Navigation';
    const groups = [mainGroup];
    const toolTabs = mainGroup.tabs;
    const toolBody = mainGroup.body;
    const groupOf = t => groups.find(g => g.tools.includes(t)) || mainGroup;
    const groupTitle = g => (g.main ? 'Værktøjer' : g.tools.join(' · '));
    cleanups.push(() =>
        groups.forEach(g => {
            g.ro.disconnect();
            g.cleanup?.();
        }),
    );

    let removeBurger = null;
    function closeBurger() {
        groups.forEach(g => {
            g.burgerMenu.hidden = true;
            g.burger?.setAttribute('aria-expanded', 'false');
        });
        removeBurger?.();
        removeBurger = null;
    }
    cleanups.push(() => removeBurger?.());

    function renderTabs(g) {
        const tabs = g.tools.map(t =>
            h(
                'button',
                {
                    type: 'button',
                    role: 'tab',
                    'aria-selected': String(t === g.tool),
                    class: 'tool-tab' + (t === g.tool ? ' active' : ''),
                    'data-tool': t,
                    title: ui.windowed && !(g.main && g.tools.length === 1) ? 'Træk fanen ud for at åbne værktøjet i sit eget vindue' : null,
                    onclick: () => selectTool(t),
                    onpointerdown: e => toolPointerDown(e, t, g),
                },
                t,
            ),
        );
        // Burgermenuen er altid synlig
        const burger = h('button', {
            type: 'button',
            class: 'tool-tab burger',
            'aria-label': 'Flere værktøjer',
            'aria-haspopup': 'true',
            'aria-expanded': 'false',
            html: icons.menu,
            onclick: () => toggleBurger(g),
        });
        g.burger = burger;
        g.tabs.replaceChildren(...tabs, h('div', { class: 'burger-wrap' }, burger, g.burgerMenu));
        g.win?.setTitle(groupTitle(g));
        fitTabs(g);
    }

    // Fanerne ændrer størrelse med vinduets bredde (teksten har samme størrelse,
    // boksen omkring kan blive smallere). Er der ikke plads til alle, ryger den
    // længst til højre ned i burgermenuen – og kommer tilbage, når der er plads.
    let tabMeasure = null;
    function fitTabs(g) {
        const tabs = [...g.tabs.querySelectorAll('.tool-tab[data-tool]')];
        if (!g.burger || !g.tabs.isConnected || !g.tabs.clientWidth) return;
        tabs.forEach(t => (t.hidden = false));
        const avail = g.tabs.clientWidth - g.burger.getBoundingClientRect().width;
        tabMeasure ||= document.createElement('canvas').getContext('2d');
        const overflow = [];
        let used = 0;
        let full = false;
        for (const tab of tabs) {
            const cs = getComputedStyle(tab);
            tabMeasure.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
            const text = Math.ceil(tabMeasure.measureText(tab.dataset.tool).width);
            const border = parseFloat(cs.borderRightWidth) || 0;
            const min = text + 8 + border; // mindst 4 px luft på hver side af teksten
            tab.style.flexBasis = `${text + 20 + border}px`;
            tab.style.minWidth = `${min}px`;
            if (!full && used + min <= avail + 0.5) used += min;
            else {
                full = true;
                tab.hidden = true;
                overflow.push(tab.dataset.tool);
            }
        }
        g.overflow = overflow;
        g.burger.classList.toggle('active', overflow.includes(g.tool));
        if (!g.burgerMenu.hidden) renderBurger(g);
    }
    document.fonts?.ready.then(() => !destroyed && groups.forEach(fitTabs));

    function renderBurger(g) {
        g.burgerMenu.replaceChildren(
            ...(g.overflow.length
                ? g.overflow.map(t => h('button', { type: 'button', role: 'menuitem', class: t === g.tool ? 'active' : '', 'data-tool': t, onclick: () => (closeBurger(), selectTool(t)) }, t))
                : [h('p', { class: 'burger-empty' }, 'Alle værktøjer vises i fanerne')]),
        );
    }
    function toggleBurger(g) {
        if (!g.burgerMenu.hidden) return closeBurger();
        closeBurger();
        renderBurger(g);
        g.burgerMenu.hidden = false;
        g.burger.setAttribute('aria-expanded', 'true');
        removeBurger = onOutsideClick([g.burgerMenu, g.burger], closeBurger);
    }

    let notesEl = null;
    function renderGroupBody(g, { focusNoteId = null } = {}) {
        g.cleanup?.();
        g.cleanup = null;
        g.body.setAttribute('aria-label', g.tool);
        // Tomme feltnoter (fx "Tilføj note" uden at skrive noget) fjernes
        if (g.tools.includes('Noter') && focusNoteId == null && pendingNoteId != null) {
            pendingNoteId = null;
            if (pruneFieldNotes(reg)) updateAllClips();
        }
        if (g.tool === 'Navigation') return g.body.replaceChildren(navigationEl());
        if (g.tool === 'Noter') {
            const panel = notesPanel({
                reg,
                jobs: active.jobs(),
                focusNoteId,
                fieldLabel: key => fieldDef(key)?.label || key,
                onFieldClick: key => scrollToField(key),
                onChange: ({ marksChanged, fieldNotes }) => {
                    setDirty();
                    const now = Date.now();
                    active.jobs().forEach(j => (j.modifiedAt = now));
                    if (fieldNotes) {
                        pendingNoteId = null;
                        updateAllClips();
                    } else if (marksChanged) updateNoteMarks();
                },
                onSelectJobs: ids => {
                    active.selected = new Set(ids);
                    active.anchor = ids[0];
                    onSelectionChanged();
                },
            });
            notesEl = panel;
            g.cleanup = () => {
                panel.cleanup?.();
                if (notesEl === panel) notesEl = null;
            };
            return g.body.replaceChildren(panel);
        }
        if (g.tool === 'Værktøj') return g.body.replaceChildren(toolsEl());
        if (g.tool === 'Opret entitet') {
            const panel = entityPanel({ user });
            g.cleanup = () => panel.cleanup?.();
            return g.body.replaceChildren(panel);
        }
        if (g.tool === 'Grupper') {
            const panel = groupsEl();
            g.cleanup = () => {
                removeGrpOutside?.();
                removeGrpOutside = null;
            };
            return g.body.replaceChildren(panel);
        }
        g.body.replaceChildren(h('div', { class: 'tool-blank', 'aria-label': g.tool }));
    }

    /** Tegn værktøjet igen, hvis det vises lige nu. */
    function refreshTool(t, opts) {
        const g = groupOf(t);
        if (g.tool === t) renderGroupBody(g, opts);
    }
    function renderTools() {
        groups.forEach(g => {
            renderTabs(g);
            renderGroupBody(g);
        });
    }

    function selectTool(t, { focusNoteId = null } = {}) {
        const g = groupOf(t);
        g.tool = t;
        if (g.main) ui.tool = t;
        if (copy.mode && groupOf('Værktøj').tool !== 'Værktøj') setCopyMode(false);
        closeBurger();
        renderTabs(g);
        renderGroupBody(g, { focusNoteId });
        if (ui.windowed && g.win) wm?.activate(g.win);
    }

    // ------------------------------------------------------------ Træk værktøjer ud (vindue baseret gui)
    function toolPointerDown(e, t, g) {
        if (!ui.windowed || !wm || e.button !== 0 || e.pointerType === 'touch') return;
        e.stopPropagation();
        const sx = e.clientX;
        const sy = e.clientY;
        let started = false;
        let ghost = null;
        let target = null; // gruppen værktøjet slippes på
        let at = null;
        const ws = () => workspace.getBoundingClientRect();
        const clearMarks = () => groups.forEach(x => x.win?.el.classList.remove('tool-drop-target'));
        const move = ev => {
            if (ev.pointerId !== e.pointerId) return;
            if (!started) {
                if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
                if (g.main && g.tools.length === 1) {
                    stop();
                    return toast('Det sidste værktøj i værktøjsmenuen kan ikke trækkes ud');
                }
                started = true;
                ghost = h('div', { class: 'drag-ghost tool-ghost', 'aria-hidden': 'true' }, t);
                document.body.append(ghost);
                document.body.classList.add('dragging-job');
            }
            ev.preventDefault();
            ghost.style.transform = `translate(${ev.clientX + 14}px, ${ev.clientY + 12}px)`;
            clearMarks();
            const el = document.elementFromPoint(ev.clientX, ev.clientY);
            const winEl = el?.closest('.float-win');
            target = groups.find(x => x.win && x.win.el === winEl) || null;
            const r = ws();
            at = { x: ev.clientX - r.left, y: ev.clientY - r.top };
            if (target && target !== g) {
                target.win.el.classList.add('tool-drop-target');
                winDrop.hidden = true;
            } else if (!target && workspace.contains(el)) {
                winDrop.textContent = 'Slip for at åbne værktøjet i et nyt vindue';
                winDrop.hidden = false;
                winDrop.style.left = `${Math.min(at.x + 12, r.width - winDrop.offsetWidth - 4)}px`;
                winDrop.style.top = `${Math.min(at.y + 12, r.height - winDrop.offsetHeight - 4)}px`;
            } else winDrop.hidden = true;
        };
        const stop = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            ghost?.remove();
            clearMarks();
            winDrop.hidden = true;
            winDrop.textContent = 'Slip for at åbne registreringen i et nyt vindue';
            document.body.classList.remove('dragging-job');
        };
        const up = ev => {
            if (ev.pointerId !== e.pointerId) return;
            const wasStarted = started;
            const dropOn = target;
            const dropAt = at;
            stop();
            if (!wasStarted || ev.type === 'pointercancel') return;
            const block = ev2 => {
                ev2.stopPropagation();
                ev2.preventDefault();
            };
            window.addEventListener('click', block, { capture: true, once: true });
            setTimeout(() => window.removeEventListener('click', block, { capture: true }), 0);
            if (dropOn && dropOn !== g) moveToolTo(t, g, dropOn);
            else if (!dropOn && dropAt) detachTool(t, g, dropAt);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
    }

    function removeFromGroup(t, g) {
        g.tools = g.tools.filter(x => x !== t);
        if (g.tool === t) g.tool = g.tools[0];
        if (!g.tools.length && !g.main) {
            // Tom menu: vinduet lukkes
            g.cleanup?.();
            g.ro.disconnect();
            g.win?.remove();
            groups.splice(groups.indexOf(g), 1);
            return;
        }
        renderTabs(g);
        renderGroupBody(g);
    }
    const byToolOrder = (a, b) => ALL_TOOLS.indexOf(a) - ALL_TOOLS.indexOf(b);
    function moveToolTo(t, from, to) {
        removeFromGroup(t, from);
        to.tools = [...to.tools, t].sort(byToolOrder);
        to.tool = t;
        if (to.main) ui.tool = t;
        renderTabs(to);
        renderGroupBody(to);
        wm.activate(to.win);
        toast(`${t} er lagt i samme menu som ${to.tools.filter(x => x !== t).join(', ')}`);
    }
    function detachTool(t, from, at) {
        const rect = { x: at.x - 60, y: at.y - 14, w: 380, h: 400 };
        if (!from.main && from.tools.length === 1) return from.win.setRect(rect); // flyt bare vinduet
        removeFromGroup(t, from);
        const g = makeGroup([t]);
        groups.push(g);
        g.win = wm.add(g.panel, { title: t, rect, kind: 'tools' });
        renderTabs(g);
        renderGroupBody(g);
    }
    // Vindue baseret gui slås fra: alle værktøjer tilbage i værktøjsmenuen
    function mergeToolGroups() {
        for (const g of groups.filter(x => !x.main)) {
            g.cleanup?.();
            g.ro.disconnect();
            g.win?.remove();
        }
        groups.splice(1);
        mainGroup.tools = [...ALL_TOOLS];
        mainGroup.win = null;
    }

    // ------------------------------------------------------------ Lås rulning (split screen)
    // Når to skemaer står ved siden af hinanden, ruller de samtidig og flugter.
    function syncScroll(v) {
        if (!ui.scrollLock || ui.windowed || views.length !== 2) return;
        const other = views.find(x => x !== v);
        if (!other || Math.abs(other.pane.scrollTop - v.pane.scrollTop) < 1) return;
        other.pane.scrollTop = v.pane.scrollTop;
    }
    const canScrollLock = () => views.length === 2 && !ui.windowed;

    // ------------------------------------------------------------ Grupper
    // Registreringer kan samles i grupper. Klik på en gruppe markerer dens
    // registreringer (og indsætter de valgte felter, hvis man er ved at kopiere).
    // Blyanten redigerer hvilke registreringer der er i gruppen; dobbeltklik
    // omdøber den. Klikker man væk fra gruppen, gemmes den automatisk.
    let grpEdit = null;
    let grpRename = null;
    let removeGrpOutside = null;

    function groupsEl() {
        removeGrpOutside?.();
        removeGrpOutside = null;
        const addGroupBtn = h(
            'button',
            {
                type: 'button',
                class: 'tool-btn grp-add',
                title: 'Opret en ny gruppe (eller markér flere registreringer og tryk Ctrl+G)',
                onclick: () => createGroup(active.selected.size > 1 ? selectedInOrder().map(j => j.id) : []),
            },
            h('span', { class: 'icon', html: icons.plus }),
            'Ny gruppe',
        );
        const panel = h(
            'div',
            { class: 'tool-panel grp-panel' },
            h('div', { class: 'grp-head' }, h('h3', { class: 'tool-heading' }, 'Grupper'), addGroupBtn),
            copy.keys.size ? h('p', { class: 'tool-text copy-status' }, 'Klik på en gruppe for at indsætte de valgte felter i alle gruppens registreringer.') : null,
            reg.groups.length
                ? h('ul', { class: 'grp-list' }, reg.groups.map(groupItem))
                : h('p', { class: 'tool-text grp-empty' }, 'Der er ingen grupper endnu. Tryk på “Ny gruppe”, eller markér flere registreringer og tryk Ctrl+G.'),
        );
        const editing = grpEdit ?? grpRename;
        if (editing != null) {
            const item = panel.querySelector(`.grp-item[data-id="${editing}"]`);
            if (item) removeGrpOutside = onOutsideClick([item], finishGroupEdit);
        }
        return panel;
    }

    function groupItem(g) {
        const editing = grpEdit === g.id;
        const renaming = editing || grpRename === g.id;
        const members = () => g.jobIds.filter(id => reg.jobs.some(j => j.id === id)).length;
        const count = h('span', { class: 'grp-count', title: 'Antal registreringer i gruppen' }, String(members()));
        const nameEl = renaming
            ? h('input', {
                  type: 'text',
                  class: 'grp-name-input',
                  value: g.name,
                  placeholder: 'Navn på gruppen',
                  'aria-label': 'Navn på gruppen',
                  oninput: e => {
                      g.name = e.target.value;
                      setDirty();
                  },
                  onkeydown: e => {
                      if (e.key === 'Escape' || (e.key === 'Enter' && !editing)) {
                          e.preventDefault();
                          finishGroupEdit();
                      } else if (e.key === 'Enter') {
                          e.preventDefault();
                          e.target.closest('.grp-item').querySelector('.grp-member input')?.focus();
                      }
                  },
              })
            : h(
                  'button',
                  {
                      type: 'button',
                      class: 'grp-name',
                      title: copy.keys.size ? 'Indsæt de valgte felter i gruppens registreringer' : 'Klik for at markere gruppens registreringer – dobbeltklik for at omdøbe',
                      onclick: e => e.detail < 2 && clickGroup(g),
                      ondblclick: () => {
                          grpRename = g.id;
                          refreshTool('Grupper');
                          focusGroupName(g.id);
                      },
                  },
                  h('span', { class: 'grp-title' }, g.name),
              );
        const pencil = h('button', {
            type: 'button',
            class: 'grp-edit' + (editing ? ' on' : ''),
            title: editing ? 'Færdig – gem gruppen' : 'Rediger hvilke registreringer der er i gruppen',
            'aria-label': editing ? `Færdig med ${g.name || 'gruppen'}` : `Rediger ${g.name}`,
            'aria-pressed': String(editing),
            html: icons.pencil,
            onclick: () => (editing ? finishGroupEdit() : startGroupEdit(g.id)),
        });
        const item = h('li', { class: 'grp-item' + (editing ? ' editing' : ''), 'data-id': g.id }, h('div', { class: 'grp-row' }, nameEl, count, pencil));
        if (editing) {
            item.append(
                h('p', { class: 'grp-help' }, 'Vælg de registreringer, der skal være i gruppen. Klik udenfor for at gemme.'),
                h(
                    'div',
                    { class: 'grp-members', role: 'group', 'aria-label': `Registreringer i ${g.name || 'gruppen'}` },
                    reg.jobs.map(j =>
                        h(
                            'label',
                            { class: 'grp-member' },
                            h('input', {
                                type: 'checkbox',
                                checked: g.jobIds.includes(j.id),
                                'data-id': j.id,
                                onchange: e => {
                                    if (e.target.checked) g.jobIds = reg.jobs.map(x => x.id).filter(id => id === j.id || g.jobIds.includes(id));
                                    else g.jobIds = g.jobIds.filter(id => id !== j.id);
                                    count.textContent = String(members());
                                    setDirty();
                                },
                            }),
                            h('span', { class: 'grp-member-name' }, j.name),
                            h('span', { class: 'grp-member-id' }, j.id),
                        ),
                    ),
                ),
                h(
                    'div',
                    { class: 'grp-actions' },
                    h('button', { type: 'button', class: 'link-btn grp-delete', onclick: () => deleteGroup(g) }, 'Slet gruppe'),
                ),
            );
        }
        return item;
    }

    function focusGroupName(id) {
        requestAnimationFrame(() => {
            const input = root.querySelector(`.grp-item[data-id="${id}"] .grp-name-input`);
            input?.focus();
            input?.select();
        });
    }
    function startGroupEdit(id) {
        grpEdit = id;
        grpRename = null;
        refreshTool('Grupper');
    }
    function finishGroupEdit() {
        const g = reg.groups.find(x => x.id === (grpEdit ?? grpRename));
        grpEdit = null;
        grpRename = null;
        if (g && !g.name.trim()) g.name = `Gruppe ${reg.groups.indexOf(g) + 1}`;
        if (g) g.name = g.name.trim();
        setDirty();
        refreshTool('Grupper');
        if (g) toast(`Gruppen “${g.name}” er gemt`);
    }
    function createGroup(jobIds) {
        if (grpEdit != null || grpRename != null) finishGroupEdit();
        const g = { id: `g${Date.now().toString(36)}`, name: '', jobIds: [...jobIds] };
        reg.groups.push(g);
        grpEdit = g.id;
        setDirty();
        if (groupOf('Grupper').tool !== 'Grupper') selectTool('Grupper');
        else refreshTool('Grupper');
        focusGroupName(g.id);
    }
    // Ctrl+G eller højreklik › Gruppér: de markerede registreringer i en ny gruppe
    function groupSelected() {
        const ids = selectedInOrder().map(j => j.id);
        if (ids.length < 2) return toast('Markér mindst to registreringer for at gruppere dem');
        createGroup(ids);
    }
    function clickGroup(g) {
        const ids = reg.jobs.filter(j => g.jobIds.includes(j.id)).map(j => j.id);
        if (!ids.length) return toast('Gruppen har ingen registreringer – tryk på blyanten for at vælge dem');
        active.selected = new Set(ids);
        active.anchor = ids[0];
        onSelectionChanged();
        if (copy.keys.size) pasteCopied();
        else toast(`${ids.length} ${ids.length === 1 ? 'registrering' : 'registreringer'} i “${g.name}” er markeret`);
    }
    function deleteGroup(g) {
        reg.groups = reg.groups.filter(x => x !== g);
        grpEdit = null;
        grpRename = null;
        setDirty();
        refreshTool('Grupper');
        toast(`Gruppen “${g.name || 'uden navn'}” er slettet`);
    }

    // ------------------------------------------------------------ Kopiér felter (Værktøj)
    // Tryk på værktøjet -> klik på de felter der skal kopieres (blå kant) -> markér
    // registreringerne i registreringsvinduet -> tryk igen for at indsætte.
    // Eller: hold Ctrl og klik på felterne, slip Ctrl, markér registreringerne og tryk Ctrl+V.
    const copy = { mode: false, keys: new Map() }; // key -> kopieret værdi

    function setCopyMode(on) {
        copy.mode = on;
        document.body.classList.toggle('copy-mode', on);
        refreshTool('Værktøj');
    }
    function markCopyFields() {
        for (const v of views) for (const [key, ref] of v.fieldRefs) ref.wrap.classList.toggle('copy-pick', copy.keys.has(key));
    }
    function clearCopy() {
        copy.keys.clear();
        markCopyFields();
        if (copy.mode) setCopyMode(false);
        else refreshTool('Værktøj');
        refreshTool('Grupper');
    }
    function toggleCopyField(v, f) {
        if (copy.keys.has(f.key)) copy.keys.delete(f.key);
        else {
            const { value, mixed } = valueFor(v, f.key);
            if (mixed) return toast(`“${f.label}” har forskellige værdier i de markerede registreringer og kan ikke kopieres`);
            copy.keys.set(f.key, value);
        }
        activate(v);
        markCopyFields();
        refreshTool('Værktøj');
        refreshTool('Grupper');
    }
    function pasteCopied() {
        const targets = active.jobs();
        if (!copy.keys.size) {
            toast('Vælg først de felter, der skal kopieres');
            return false;
        }
        if (!targets.length) {
            toast('Markér de registreringer, felterne skal indsættes i');
            return false;
        }
        const now = Date.now();
        const changes = [];
        for (const [key, value] of copy.keys) {
            const before = new Map(targets.map(j => [j.id, j.fields[key] ?? '']));
            for (const j of targets) {
                j.fields[key] = value;
                j.modifiedAt = now;
                changedJobs.add(j.id);
            }
            changes.push({ key, ids: targets.map(j => j.id), before, after: value });
        }
        pushHistory({ changes, t: now });
        for (const v of views) for (const key of copy.keys.keys()) refreshField(v, key, { force: true });
        for (const v of views) updateDateOrderMarks(v);
        setDirty();
        active.lastEdit = now;
        const n = copy.keys.size;
        toast(`${n} ${n === 1 ? 'felt' : 'felter'} indsat i ${targets.length} ${targets.length === 1 ? 'registrering' : 'registreringer'}`);
        clearCopy();
        return true;
    }

    // Værktøj: vis/skjul de skjulte felter, kopiér felter og lås rulning.
    function toolsEl() {
        const n = hiddenFields().length;
        const eyeBtn = h(
            'button',
            {
                type: 'button',
                class: 'tool-btn show-hidden-btn' + (ui.showHidden ? ' on' : ''),
                'aria-pressed': String(ui.showHidden),
                disabled: !n,
                title: !n ? 'Der er ingen skjulte felter' : ui.showHidden ? 'Skjul felterne igen' : 'Vis alle skjulte felter',
                onclick: () => {
                    ui.showHidden = !ui.showHidden;
                    views.forEach(renderForm);
                    refreshTool('Værktøj');
                },
            },
            // Øje med streg over, når felterne er skjult; åbent øje når de vises
            h('span', { class: 'icon', html: ui.showHidden ? icons.eye : icons.eyeOff }),
            h('span', {}, !n ? 'Ingen skjulte felter' : ui.showHidden ? 'Skjul felterne igen' : `Vis alle skjulte felter (${n})`),
        );
        const copyBtn = h(
            'button',
            {
                type: 'button',
                class: 'tool-btn copy-btn' + (copy.mode ? ' on' : ''),
                'aria-pressed': String(copy.mode),
                title: copy.mode ? 'Indsæt de valgte felter i de markerede registreringer' : 'Kopiér felter til andre registreringer',
                onclick: () => {
                    if (!copy.mode) {
                        copy.keys.clear();
                        markCopyFields();
                        return setCopyMode(true);
                    }
                    if (!copy.keys.size) return clearCopy();
                    pasteCopied();
                },
            },
            h('span', { class: 'icon', html: icons.copy }),
            h('span', {}, copy.mode ? (copy.keys.size ? 'Indsæt i markerede registreringer' : 'Annuller kopiering') : 'Kopiér felter'),
        );
        const status = copy.mode
            ? h(
                  'p',
                  { class: 'tool-text copy-status' },
                  copy.keys.size
                      ? `${copy.keys.size} ${copy.keys.size === 1 ? 'felt' : 'felter'} valgt: ${[...copy.keys.keys()].map(k => fieldDef(k).label).join(', ')}. Markér registreringerne i registreringsvinduet og tryk på knappen igen for at indsætte.`
                      : 'Klik på de felter i skemaet, der skal kopieres. De får en blå kant.',
                  ' ',
                  h('button', { type: 'button', class: 'link-btn', onclick: clearCopy }, 'Annuller'),
              )
            : h('p', { class: 'tool-text' }, 'Tip: Hold Ctrl nede og klik på felterne, slip Ctrl, markér registreringerne og tryk Ctrl+V.');
        const canLock = canScrollLock();
        const locked = ui.scrollLock && canLock;
        const lockBtn = h(
            'button',
            {
                type: 'button',
                class: 'tool-btn scroll-lock-btn' + (locked ? ' on' : ''),
                'aria-pressed': String(locked),
                disabled: !canLock,
                title: !canLock ? 'Kan bruges, når to skemaer står ved siden af hinanden (split screen)' : locked ? 'Lås rulningen op igen' : 'Rul de to skemaer samtidig, så de flugter med hinanden',
                onclick: () => {
                    ui.scrollLock = !ui.scrollLock;
                    if (ui.scrollLock) {
                        const other = views.find(x => x !== active);
                        if (other) other.pane.scrollTop = active.pane.scrollTop;
                    }
                    refreshTool('Værktøj');
                    toast(ui.scrollLock ? 'Scroll lock: de to skemaer ruller nu samtidig' : 'Scroll lock er slået fra');
                },
            },
            h('span', { class: 'icon', html: icons.scrollLock }),
            h('span', {}, 'Scroll lock'),
        );
        return h(
            'div',
            { class: 'tool-panel' },
            h('h3', { class: 'tool-heading' }, 'Skjulte felter'),
            eyeBtn,
            h('a', { href: '#/indstillinger', class: 'tool-link' }, 'Rediger skabeloner under Indstillinger'),
            h('h3', { class: 'tool-heading' }, 'Kopiér felter'),
            copyBtn,
            status,
            h('h3', { class: 'tool-heading' }, 'Split screen'),
            lockBtn,
            h('p', { class: 'tool-text' }, canLock ? (locked ? 'De to skemaer ruller samtidig.' : 'Lås rulningen, så de to skemaer ruller samtidig og flugter.') : 'Træk en registrering over på skemaet for at få to skemaer ved siden af hinanden.'),
        );
    }

    // Feltet brugeren står i (i det aktive skema), fremhæves med fed i navigationen.
    function markActiveNavField() {
        root.querySelectorAll('.tool-body .nav-fields button').forEach(b => b.classList.toggle('active', b.dataset.key === active?.activeField));
    }

    // Navigation: titlerne (i skabelonens rækkefølge og med dens navne) – klik hopper til afsnittet.
    function navigationEl() {
        return h(
            'ul',
            { class: 'nav-list' },
            templateSections().map(sec =>
                h(
                    'li',
                    { class: 'nav-item' },
                    h('div', { class: 'nav-box' }, h('div', { class: 'nav-head' }, h('button', { type: 'button', class: 'nav-title', onclick: () => scrollToSection(sec.id) }, sec.title))),
                ),
            ),
        );
    }

    function scrollToSection(id) {
        const v = active;
        const el = v.form.querySelector(`[data-sec="${id}"]`);
        if (!el) return;
        const title = el.querySelector('.section-title');
        const top = title.getBoundingClientRect().top - v.pane.getBoundingClientRect().top + v.pane.scrollTop;
        v.pane.scrollTo({ top: top - v.sticky.offsetHeight - 16, behavior: 'smooth' });
    }

    function scrollToField(key) {
        const ref = active.fieldRefs.get(key);
        if (!ref) return;
        ref.wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
        (ref.input.type === 'hidden' ? ref.control.querySelector('input:not([type=hidden]), .chip-add') : ref.input)?.focus({ preventScroll: true });
        ref.wrap.classList.add('flash');
        setTimeout(() => ref.wrap.classList.remove('flash'), 900);
    }
    // ------------------------------------------------------------ Størrelser (træk i kanterne)
    const toolsPanel = h('section', { class: 'tools-panel', 'aria-label': 'Værktøjer' });
    const panelHeadWrap = h('div', { class: 'panel-head-wrap' });
    const side = h('aside', { class: 'side' });
    const workspace = h('div', { class: 'workspace' });
    const grip = h('div', {
        class: 'tools-grip',
        role: 'separator',
        tabindex: '0',
        'aria-orientation': 'horizontal',
        'aria-label': 'Træk for at ændre størrelsen på værktøjsmenuen',
        title: 'Træk op eller ned',
    });
    // Kanten mellem skema og højre side: træk til venstre/højre (eller op/ned på små skærme).
    const sideSplit = h('div', {
        class: 'side-split',
        role: 'separator',
        tabindex: '0',
        'aria-label': 'Træk for at ændre størrelsen på registreringsvinduet og værktøjsmenuen',
        title: 'Træk for at ændre størrelsen',
    });

    function applySizes() {
        if (ui.toolsRatio != null) side.style.setProperty('--tools-h', pct(ui.toolsRatio));
        if (ui.sideW != null) {
            workspace.style.setProperty('--side-w', pct(ui.sideW));
            header.style.setProperty('--side-w', pct(ui.sideW)); // knapperne over listen følger kolonnen
        }
        if (ui.sideH != null) workspace.style.setProperty('--side-hp', pct(ui.sideH));
        area.style.setProperty('--split', pct(ui.split));
    }

    function setToolsHeight(px) {
        if (ui.windowed) return; // vinduerne har deres egen størrelse
        const min = toolTabs.offsetHeight + 2;
        const max = Math.max(min, side.clientHeight - panelHeadWrap.offsetHeight);
        ui.toolsRatio = Math.min(max, Math.max(min, px)) / side.clientHeight;
        applySizes();
    }
    function setSideSize(px) {
        const w = workspace.getBoundingClientRect();
        if (isStacked()) {
            ui.sideH = Math.min(w.height - 120, Math.max(90, px)) / w.height;
        } else {
            ui.sideW = Math.min(w.width - 320, Math.max(300, px)) / w.width;
        }
        applySizes();
    }
    function setSplit(px) {
        const a = area.getBoundingClientRect();
        const total = isVertical() ? a.height : a.width;
        ui.split = Math.min(0.8, Math.max(0.2, px / total));
        applySizes();
        views.forEach(v => v.form.querySelectorAll('textarea').forEach(autosize));
    }

    /** Fælles træk-logik. onMove får (dx, dy) siden start. */
    function dragHandle(el, { threshold = 0, onStart, onMove, cls }) {
        el.addEventListener('pointerdown', e => {
            if (e.button !== 0) return;
            if (el === toolTabs && (e.target.closest('.burger-menu') || ui.windowed)) return; // i vindue baseret gui trækkes fanerne ud
            if (threshold === 0) e.preventDefault();
            const sx = e.clientX;
            const sy = e.clientY;
            const start = onStart();
            const c = typeof cls === 'function' ? cls() : cls;
            let dragging = false;
            const move = ev => {
                if (ev.pointerId !== e.pointerId) return;
                const dx = ev.clientX - sx;
                const dy = ev.clientY - sy;
                if (!dragging && Math.hypot(dx, dy) < threshold) return;
                if (!dragging) {
                    dragging = true;
                    document.body.classList.add('resizing', c);
                    closeBurger();
                }
                ev.preventDefault();
                onMove(start, dx, dy);
            };
            const up = ev => {
                if (ev.pointerId !== e.pointerId) return;
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', up);
                window.removeEventListener('pointercancel', up);
                document.body.classList.remove('resizing', c);
                if (dragging) {
                    // Et træk må ikke samtidig tælle som et klik.
                    const block = ev2 => {
                        ev2.stopPropagation();
                        ev2.preventDefault();
                    };
                    window.addEventListener('click', block, { capture: true, once: true });
                    setTimeout(() => window.removeEventListener('click', block, { capture: true }), 0);
                }
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
            window.addEventListener('pointercancel', up);
        });
    }

    dragHandle(grip, { cls: 'resize-row', onStart: () => toolsPanel.offsetHeight, onMove: (h0, dx, dy) => setToolsHeight(h0 - dy) });
    dragHandle(toolTabs, { threshold: 6, cls: 'resize-row', onStart: () => toolsPanel.offsetHeight, onMove: (h0, dx, dy) => setToolsHeight(h0 - dy) });
    dragHandle(sideSplit, {
        cls: 'resize-side',
        onStart: () => (isStacked() ? side.offsetHeight : side.offsetWidth),
        onMove: (s0, dx, dy) => setSideSize(isStacked() ? s0 - dy : s0 - dx),
    });
    dragHandle(paneSplit, {
        cls: () => (isVertical() ? 'resize-split-v' : 'resize-split'),
        onStart: () => (isVertical() ? views[0].el.offsetHeight : views[0].el.offsetWidth),
        onMove: (s0, dx, dy) => setSplit(isVertical() ? s0 + dy : s0 + dx),
    });

    function keyResize(el, get, set) {
        el.addEventListener('keydown', e => {
            const step = e.shiftKey ? 80 : 24;
            const keys = { ArrowUp: step, ArrowLeft: step, ArrowDown: -step, ArrowRight: -step };
            if (!(e.key in keys)) return;
            e.preventDefault();
            set(get() + keys[e.key]);
        });
    }
    keyResize(grip, () => toolsPanel.offsetHeight, setToolsHeight);
    keyResize(sideSplit, () => (isStacked() ? side.offsetHeight : side.offsetWidth), setSideSize);
    keyResize(paneSplit, () => -(isVertical() ? views[0].el.offsetHeight : views[0].el.offsetWidth), x => setSplit(-x));

    // ------------------------------------------------------------ Gem
    function save() {
        if (pruneFieldNotes(reg)) updateAllClips(); // tomme feltnoter gemmes ikke
        const d = today();
        for (const j of reg.jobs) {
            // Kun registreringer der faktisk er ændret i forhold til det gemte
            if (savedJobSigs.get(j.id) === jobSig(j)) continue;
            j.fields.opdateringsdato = d;
            j.fields.opdateretAf = user.id;
        }
        changedJobs.clear();
        saveRegistration(structuredClone(reg));
        savedSig = regSig(reg);
        savedJobSigs = new Map(reg.jobs.map(j => [j.id, jobSig(j)]));
        computeDirty();
        for (const v of views) for (const key of ['opdateringsdato', 'opdateretAf']) refreshField(v, key);
        toast('Registreringen er gemt');
    }

    const onKey = e => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
        const k = e.key.toLowerCase();
        if (k === 's') {
            e.preventDefault();
            save();
            return;
        }
        // Ctrl+G: de markerede registreringer samles i en gruppe (Grupper åbnes, så den kan navngives)
        if (k === 'g' && !e.target.closest?.('input, textarea, [contenteditable="true"]') && !document.querySelector('.modal-overlay')) {
            e.preventDefault();
            groupSelected();
            return;
        }
        // Ctrl+V uden for et tekstfelt: indsæt de felter, der er valgt med Ctrl+klik
        if (k === 'v' && copy.keys.size && !e.target.closest?.('input, textarea, [contenteditable="true"]') && !document.querySelector('.modal-overlay')) {
            e.preventDefault();
            pasteCopied();
            return;
        }
        // Ctrl+Z / Ctrl+Y fortryder og gentager ændringer i skemaets felter.
        // (I noter, søgefeltet og når et job omdøbes bruges browserens egen fortryd.)
        if (k !== 'z' && k !== 'y') return;
        if (e.target.closest?.('.note-editor, .job-rename, .jobs-search, .modal, .sort-menu')) return;
        if (document.querySelector('.modal-overlay, .viewer-overlay')) return;
        e.preventDefault();
        if (k === 'y' || (k === 'z' && e.shiftKey)) redoField();
        else undoField();
    };
    document.addEventListener('keydown', onKey);
    cleanups.push(() => document.removeEventListener('keydown', onKey));

    // Ctrl holdt nede: felterne kan vælges til kopiering (markøren viser det). Esc annullerer.
    const onCtrl = e => {
        if (e.key === 'Control' || e.key === 'Meta') document.body.classList.toggle('ctrl-held', e.type === 'keydown');
        if (e.type === 'keydown' && e.key === 'Escape' && (copy.mode || copy.keys.size) && !document.querySelector('.modal-overlay, .viewer-overlay, .field-menu, .row-menu')) {
            if (e.target.closest?.('.cat, .combo')) return;
            clearCopy();
        }
    };
    const onBlurWin = () => document.body.classList.remove('ctrl-held');
    document.addEventListener('keydown', onCtrl);
    document.addEventListener('keyup', onCtrl);
    window.addEventListener('blur', onBlurWin);
    cleanups.push(() => {
        document.removeEventListener('keydown', onCtrl);
        document.removeEventListener('keyup', onCtrl);
        window.removeEventListener('blur', onBlurWin);
        document.body.classList.remove('ctrl-held', 'copy-mode', 'moving-win', 'resizing-win');
    });

    // ------------------------------------------------------------ Vindue-baseret gui
    // Skemaet/skemaerne, registreringsvinduet og værktøjsmenuen bliver hver sit vindue,
    // som kan flyttes rundt. Registreringer kan trækkes ud af registreringsvinduet og
    // bliver til deres egne små skema-vinduer. Ingen split screen imens.
    let wm = null;
    let jobsWin = null;
    let toolsWin = null;
    const jobsPanel = h('section', { class: 'jobs-panel', 'aria-label': 'Registreringer' });
    const winDrop = h('div', { class: 'win-drop', hidden: true }, 'Slip for at åbne registreringen i et nyt vindue');

    function updateWinBtn() {
        const small = isStacked();
        const label = ui.windowed ? 'Lås vindue baseret gui' : 'Åben vindue baseret gui';
        winBtn.classList.toggle('on', ui.windowed);
        // "Et vindue" (låst) eller "flere vinduer" (stablede vinduer)
        winBtn.querySelector('.icon').innerHTML = ui.windowed ? icons.windows : icons.window;
        winBtn.setAttribute('aria-pressed', String(ui.windowed));
        winBtn.setAttribute('aria-label', label);
        winBtn.title = small ? 'Vindue baseret gui kan ikke bruges, når vinduet er så lille' : label;
        winBtn.disabled = small && !ui.windowed;
    }

    function openViewWindow(v, rect) {
        v.win = wm.add(v.el, { title: '', rect, closable: true, kind: 'skema', onClose: () => closeView(v) });
        renderSticky(v);
    }

    function layoutWindows() {
        if (!wm) return;
        for (const v of views) if (!v.win) openViewWindow(v);
        workspace.classList.toggle('multi', views.length > 1);
        views.forEach(v => v.el.classList.toggle('active', v === active));
    }

    function setWindowed(on) {
        if (on && isStacked()) return updateWinBtn();
        if (on === !!wm) return updateWinBtn();
        closeSpellMenu();
        closeFieldMenu();
        if (on) {
            const ws = workspace.getBoundingClientRect();
            const G = 8;
            const rel = el => {
                const r = el.getBoundingClientRect();
                return { x: r.left - ws.left + G, y: r.top - ws.top + G, w: r.width - 2 * G, h: r.height - 2 * G };
            };
            const viewRects = views.map(v => rel(v.el));
            const jobsRect = ui.winRects?.jobs || rel(jobsPanel);
            const toolsRect = ui.winRects?.tools || rel(toolsPanel);
            ui.windowed = true;
            workspace.classList.add('windowed');
            wm = createWindowing(workspace, {
                onActivate: win => {
                    const v = views.find(x => x.win === win);
                    if (v) activate(v);
                },
            });
            jobsWin = wm.add(jobsPanel, { title: 'Registreringsvindue', rect: jobsRect, kind: 'jobs' });
            toolsWin = wm.add(toolsPanel, { title: 'Værktøjer', rect: toolsRect, kind: 'tools' });
            mainGroup.win = toolsWin;
            views.forEach((v, i) => openViewWindow(v, viewRects[i]));
            workspace.append(winDrop);
            layoutWindows();
            renderTools(); // fanerne kan nu trækkes ud
            wm.activate(active.win);
            toast('Vindue baseret gui er åben – træk i titellinjerne for at flytte vinduerne');
        } else {
            ui.winRects = { jobs: jobsWin.rect(), tools: toolsWin.rect() };
            // Alle ændringer bevares; det senest ændrede skema bliver hovedskemaet.
            const main = views.reduce((a, b) => (b.lastEdit > a.lastEdit ? b : a), active);
            views.splice(0, views.length, main);
            mergeToolGroups(); // alle værktøjer tilbage i værktøjsmenuen
            wm.destroy();
            wm = jobsWin = toolsWin = null;
            main.win = null;
            winDrop.remove();
            workspace.classList.remove('windowed', 'multi');
            side.replaceChildren(sideSplit, jobsPanel, toolsPanel);
            ui.windowed = false;
            active = main;
            layout();
            updateRowSelection();
            markActiveNavField();
            broadcast();
            renderTools();
            onResize();
            toast('Vindue baseret gui er låst – menuerne er tilbage på deres plads');
        }
        updateWinBtn();
    }

    // Træk en registrering ud af registreringsvinduet -> nyt skema-vindue
    function openJobWindow(id, at) {
        if (!wm) return;
        const ws = workspace.getBoundingClientRect();
        const v = createView([id]);
        views.push(v);
        active = v;
        openViewWindow(v, {
            x: at.x - 60,
            y: at.y - 16,
            w: Math.min(620, Math.max(360, ws.width * 0.42)),
            h: Math.min(560, Math.max(300, ws.height * 0.7)),
        });
        renderView(v);
        layoutWindows();
        updateRowSelection();
        markActiveNavField();
        broadcast();
        refreshTool('Noter');
        noteOpened(v);
    }

    // For lille skærm: indstillingerne sættes som hvis vindue baseret gui var slået fra
    const stackedMq = matchMedia(STACKED);
    const onStacked = () => {
        if (stackedMq.matches && wm) setWindowed(false);
        updateWinBtn();
    };
    stackedMq.addEventListener('change', onStacked);
    cleanups.push(() => {
        stackedMq.removeEventListener('change', onStacked);
        wm?.destroy();
    });

    const onResize = () => views.forEach(v => v.form.querySelectorAll('textarea').forEach(autosize));
    window.addEventListener('resize', onResize);
    cleanups.push(() => window.removeEventListener('resize', onResize));
    cleanups.push(closeSpellMenu);
    cleanups.push(() => notesEl?.cleanup?.());
    cleanups.push(() => document.body.classList.remove('dragging-job', 'resizing'));

    // ------------------------------------------------------------ Opbygning
    const firstId = reg.jobs.some(j => j.id === jobId) ? jobId : reg.jobs[0]?.id;
    const first = createView(firstId != null ? [firstId] : []);
    views.push(first);
    active = first;
    const startWindowed = ui.windowed;
    ui.windowed = false;

    panelHeadWrap.append(panelHead, addBtn, h('div', { class: 'jobs-search-wrap' }, jobSearch, h('span', { class: 'icon', html: icons.search })), headMenu);
    toolsPanel.append(grip, toolTabs, toolBody);
    jobsPanel.append(panelHeadWrap, jobList);
    side.append(sideSplit, jobsPanel, toolsPanel);
    workspace.append(area, side);
    root.append(header, workspace);
    applySizes();
    layout();
    updateWinBtn();
    computeDirty();
    updateUnhideBtn();
    renderView(first);
    renderJobList();
    renderTools();
    broadcast();
    updateHistoryButtons();
    noteOpened(first);
    jobList.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
    if (startWindowed) setWindowed(true); // som da siden sidst blev forladt

    // Til "Se detaljer" i gem-dialogen: hvilke jobs og felter er ændret – før og efter.
    function getChanges() {
        const saved = getRegistration(regKey) || original;
        const savedJobs = new Map(saved.jobs.map(j => [j.id, j]));
        const text = html => {
            const t = document.createElement('template');
            t.innerHTML = html || '';
            return t.content.textContent.trim();
        };
        const show = (key, v) => (fieldDef(key)?.date ? formatDisplayDate(v) : v ?? '');
        const out = [];
        const current = new Set(reg.jobs.map(j => j.id));
        for (const old of saved.jobs) if (!current.has(old.id)) out.push({ title: `${old.name} (ID ${old.id})`, changes: [], note: 'Registreringen slettes.' });
        const fieldNoteText = (r, id) =>
            (r.fieldNotes || [])
                .filter(n => n.jobIds.includes(id) && text(n.html))
                .map(n => `${fieldDef(n.key)?.label || n.key}: ${text(n.html)}`)
                .join(' · ');
        for (const job of reg.jobs) {
            const old = savedJobs.get(job.id);
            const changes = [];
            if (!old) {
                out.push({ title: `${job.name} (ID ${job.id})`, changes: [], note: 'Ny registrering.' });
                continue;
            }
            if (old.name !== job.name) changes.push({ label: 'Navn', before: old.name, after: job.name });
            const fa = fieldNoteText(saved, job.id);
            const fb = fieldNoteText(reg, job.id);
            if (fa !== fb) changes.push({ label: 'Noter til felter', before: fa, after: fb });
            for (const sec of templateSections()) {
                for (const f of sec.fields) {
                    const a = old.fields[f.key] ?? '';
                    const b = job.fields[f.key] ?? '';
                    if (a !== b) changes.push({ label: f.label, before: show(f.key, a), after: show(f.key, b) });
                }
            }
            if (text(old.note) !== text(job.note)) changes.push({ label: 'Note', before: text(old.note), after: text(job.note) });
            if (changes.length) out.push({ title: `${job.name} (ID ${job.id})`, changes });
        }
        const groupText = groups => (groups || []).map(g => `Registrering ${g.jobIds.join(', ')}: ${text(g.html)}`).join(' · ');
        const ga = groupText(saved.noteGroups);
        const gb = groupText(reg.noteGroups);
        if (ga !== gb) out.push({ title: 'Fælles noter', changes: [{ label: 'Fælles noter', before: ga, after: gb }] });
        const grpText = list => (list || []).map(g => `${g.name}: ${g.jobIds.join(', ')}`).join(' · ');
        if (grpText(saved.groups) !== grpText(reg.groups)) out.push({ title: 'Grupper', changes: [{ label: 'Grupper', before: grpText(saved.groups), after: grpText(reg.groups) }] });
        const oa = saved.jobs.map(j => j.id).join(', ');
        const ob = reg.jobs.map(j => j.id).join(', ');
        if (oa !== ob) out.push({ title: 'Rækkefølge i Registreringer', changes: [{ label: 'Rækkefølge (ID)', before: oa, after: ob }] });
        return out;
    }

    return {
        isDirty: () => computeDirty(),
        save,
        getChanges,
        destroy: () => {
            destroyed = true;
            cleanups.forEach(fn => fn());
        },
    };
}
