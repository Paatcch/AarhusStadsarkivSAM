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
import { loadTemplates, resolveSections, hiddenKeys, fieldDef, loadJobLayouts, saveJobLayouts, addTemplate, deleteTemplate } from '../templates.js';
import { notesPanel, hasNote, fieldNotesFor, addFieldNote, pruneFieldNotes, isEmpty as noteIsEmpty } from '../notes.js';
import { fileStage, FILE_CHANNEL } from '../filedoc.js';
import { entityPanel } from '../entities.js';
import { entityInput, multiField, splitMulti, MULTI_SEP } from '../entityfield.js';
import { createWindowing } from '../windows.js';

// Alle værktøjerne i rækkefølge. Er der ikke plads til dem alle i fanerne, ryger
// den længst til højre ned i burgermenuen (og kommer tilbage, når der er plads).
const ALL_TOOLS = ['Navigation', 'Værktøj', 'Noter', 'Opret entitet', 'Hjælp']; // grupper er nu mapper i registreringsvinduet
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
    // Felternes værdier ved sidste gem – felter med ugemte ændringer får en lille rød prik (image 15)
    const fieldSig = val => JSON.stringify(val == null || (Array.isArray(val) && !val.length) ? '' : val);
    const snapFields = jobs => new Map(jobs.map(j => [j.id, new Map(Object.entries(j.fields || {}).map(([k, val]) => [k, fieldSig(val)]))]));
    let savedFields = snapFields(original.jobs);
    function isUnsaved(v, f) {
        if (f.auto) return false;
        return v.jobs().some(j => {
            const saved = savedFields.get(j.id);
            const now = fieldSig(j.fields[f.key]);
            if (!saved) return now !== fieldSig('');
            return (saved.get(f.key) ?? fieldSig('')) !== now;
        });
    }
    function updateUnsavedDots() {
        for (const v of views) for (const ref of v.fieldRefs.values()) ref.wrap.classList.toggle('unsaved', isUnsaved(v, ref.f));
    }
    let dirtyRaf = 0;
    const computeDirty = () => {
        cancelAnimationFrame(dirtyRaf);
        dirtyRaf = 0;
        updateUnsavedDots();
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

    // Headerens ikoner (SPEC.md): 1. luk, 2. gem, 3. fortryd (Ctrl+Z), 4. gentag
    // (Ctrl+Y – grå indtil man har fortrudt), 5. eksportér (gør endnu ingenting),
    // 6. gem skabelon, 7. tilføj skabelon, 8. skjulte felter (øje med streg – grå
    // når intet er skjult) og 9. vindue baseret gui (lidt tykkere venstre kant).
    const saveBtn = toolBtn(icons.save, 'Gem registreringen (Ctrl+S)', save);
    saveBtn.classList.add('save-btn');
    const undoBtn = toolBtn(icons.undo, 'Fortryd (Ctrl+Z)', () => undoField());
    const redoBtn = toolBtn(icons.redo, 'Gentag (Ctrl+Y)', () => redoField());
    const winBtn = toolBtn(icons.window, 'Åben vindue baseret view', () => setWindowed(!ui.windowed));
    winBtn.classList.add('win-toggle');
    undoBtn.classList.add('hist-undo');
    redoBtn.classList.add('hist-redo');

    // Skjulte felter: øje med en streg over. Grå når der ikke er skjulte felter, sort når der er.
    const unhideBtn = toolBtn(icons.eyeOff, 'Vis skjulte felter igen', () => toggleUnhideMenu());
    unhideBtn.classList.add('unhide-btn');
    unhideBtn.setAttribute('aria-haspopup', 'true');
    unhideBtn.setAttribute('aria-expanded', 'false');
    const unhideMenu = h('div', { class: 'head-drop unhide-menu', role: 'menu', hidden: true });
    // Gem skabelon / Tilføj skabelon (rulleliste med de gemte skabeloner)
    const saveTplBtn = toolBtn(icons.templateSave, 'Gem de skjulte felter som en skabelon', () => saveAsTemplate(), h('span', { class: 'tpl-text' }, 'Gem skabelon'));
    saveTplBtn.classList.add('tpl-btn', 'save-tpl-btn');
    const addTplBtn = toolBtn(icons.template, 'Læg en gemt skabelon på de markerede registreringer', () => toggleTplMenu(), h('span', { class: 'tpl-text' }, 'Tilføj skabelon'));
    addTplBtn.append(h('span', { class: 'icon tpl-caret', html: icons.chevronDown }));
    addTplBtn.classList.add('tpl-btn', 'add-tpl-btn');
    addTplBtn.setAttribute('aria-haspopup', 'true');
    addTplBtn.setAttribute('aria-expanded', 'false');
    const tplMenu = h('div', { class: 'head-drop tpl-menu', role: 'menu', hidden: true });

    // Registreringsvinduets ikoner (image 12–14): sortér, markér/fjern markering af
    // alle, ny registrering og ny tom gruppe. Med låst gui står de i den hvide
    // header lige over registreringsvinduet; i vindue baseret gui står de under
    // den blå overskrift med søgefeltet.
    const sortBtn = toolBtn(icons.sort, 'Sortér registreringerne', () => toggleSortMenu());
    sortBtn.classList.add('sort-btn');
    sortBtn.setAttribute('aria-haspopup', 'true');
    sortBtn.setAttribute('aria-expanded', 'false');
    const sortMenu = h('div', { class: 'sort-menu', role: 'menu', hidden: true });
    const markAllBtn = toolBtn(icons.checkAll, 'Markér alle registreringer', () => toggleMarkAll());
    markAllBtn.classList.add('mark-all-btn');
    const newRegBtn = toolBtn(icons.plus, 'Tilføj ny registrering', () => newRegistration());
    newRegBtn.classList.add('new-reg-btn');
    const newGroupBtn = toolBtn(icons.folder, 'Tilføj en ny tom gruppe', () => createGroup([]));
    newGroupBtn.classList.add('new-group-btn');
    const listTools = h('div', { class: 'list-tools', role: 'toolbar', 'aria-label': 'Registreringer' }, h('div', { class: 'sort-wrap' }, sortBtn, sortMenu), markAllBtn, newRegBtn, newGroupBtn);
    const jobsTools = h('div', { class: 'jobs-tools' }, listTools);

    const header = h(
        'div',
        { class: 'skema-header' },
        h(
            'div',
            { class: 'skema-tools', role: 'toolbar', 'aria-label': 'Registrering' },
            toolBtn(icons.back, 'Luk registreringen og gå til Aktuelle jobs', () => navigate('#/')),
            saveBtn,
            undoBtn,
            redoBtn,
            toolBtn(icons.exportDoc, 'Eksportér', () => {}),
            saveTplBtn,
            h('div', { class: 'head-drop-wrap' }, addTplBtn, tplMenu),
            h('div', { class: 'head-drop-wrap' }, unhideBtn, unhideMenu),
            winBtn,
        ),
        jobsTools,
    );

    // ------------------------------------------------------------ Fortryd / gentag
    // Én fælles historik for felterne og registreringsvinduet (flyt, sortér, ny,
    // dupliker, slet og omdøb). Felter: hver ændring husker værdierne før og efter
    // for de berørte jobs; hurtige tastetryk i samme felt samles til én ændring.
    const fieldHist = { undo: [], redo: [] };
    const sameIds = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

    function updateHistoryButtons() {
        undoBtn.disabled = !fieldHist.undo.length;
        redoBtn.disabled = !fieldHist.redo.length; // grå (deaktiveret) indtil man har fortrudt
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
        if (!e.list) goToEntry(e); // tilbage til den registrering, ændringen blev lavet i
        if (e.list) applyList(e, 'before');
        else applyField(e, 'before');
        fieldHist.redo.push(e);
        updateHistoryButtons();
        if (e.list) {
            flashListChange(e, 'before');
            toast(`Fortrudt: ${e.label}`);
        } else flashField(e.key ?? e.changes[0]?.key);
    }
    function redoField() {
        const e = fieldHist.redo.pop();
        if (!e) return;
        if (!e.list) goToEntry(e);
        if (e.list) applyList(e, 'after');
        else applyField(e, 'after');
        fieldHist.undo.push(e);
        updateHistoryButtons();
        if (e.list) {
            flashListChange(e, 'after');
            toast(`Gentaget: ${e.label}`);
        } else flashField(e.key ?? e.changes[0]?.key);
    }
    // De registreringer der faktisk er flyttet (ikke dem der bare er rykket en plads):
    // alt uden for den længste del, der står i samme indbyrdes rækkefølge før og efter.
    function movedIds(before, after) {
        const pos = new Map(before.map((id, i) => [id, i]));
        const seq = after.filter(id => pos.has(id));
        const tails = [];
        const prev = new Array(seq.length);
        const tailIdx = [];
        seq.forEach((id, i) => {
            const v = pos.get(id);
            let lo = 0;
            let hi = tails.length;
            while (lo < hi) {
                const m = (lo + hi) >> 1;
                if (tails[m] < v) lo = m + 1;
                else hi = m;
            }
            tails[lo] = v;
            tailIdx[lo] = i;
            prev[i] = lo ? tailIdx[lo - 1] : -1;
        });
        const keep = new Set();
        for (let i = tailIdx[tails.length - 1] ?? -1; i >= 0; i = prev[i]) keep.add(seq[i]);
        return seq.filter(id => !keep.has(id));
    }
    // Ændringer i registreringsvinduet: de berørte rækker rulles frem og blinker kort rødt
    function flashListChange(e, target) {
        const { before: b, after: a } = e;
        const jobIds = new Set();
        const groupIds = new Set();
        if (e.kind === 'order') {
            movedIds(b.order, a.order).forEach(id => jobIds.add(id));
        } else if (e.kind === 'rename') {
            const old = new Map(b.names);
            for (const [id, name] of a.names) if (old.get(id) !== name) jobIds.add(id);
        } else {
            const sig = j => JSON.stringify([j.name, j.fields]);
            const bj = new Map(b.jobs.map(j => [j.id, sig(j)]));
            const aj = new Map(a.jobs.map(j => [j.id, sig(j)]));
            for (const id of new Set([...bj.keys(), ...aj.keys()])) if (bj.get(id) !== aj.get(id)) jobIds.add(id);
            // Rækkefølgen (fx en registrering trukket til en ny plads)
            movedIds(b.jobs.map(j => j.id), a.jobs.map(j => j.id)).forEach(id => jobIds.add(id));
            const bg = new Map(b.groups.map(g => [g.id, g]));
            const ag = new Map(a.groups.map(g => [g.id, g]));
            for (const id of new Set([...bg.keys(), ...ag.keys()])) {
                const x = bg.get(id);
                const y = ag.get(id);
                if (!x || !y || x.name !== y.name) groupIds.add(id);
                const xs = new Set(x?.jobIds || []);
                const ys = new Set(y?.jobIds || []);
                for (const j of new Set([...xs, ...ys])) if (xs.has(j) !== ys.has(j)) jobIds.add(j);
            }
        }
        // Forsvinder en registrering eller gruppe (fx fortryd af "ny gruppe"), er der ingen
        // række at farve – så får hele registreringsvinduet kort en rød kant i stedet.
        if (e.kind === 'jobs') {
            const from = target === 'before' ? a : b;
            const to = target === 'before' ? b : a;
            const ids = x => new Set([...x.jobs.map(j => `j${j.id}`), ...x.groups.map(g => `g${g.id}`)]);
            const left = ids(to);
            if ([...ids(from)].some(id => !left.has(id))) {
                const box = jobList.closest('.jobs-panel') || jobList;
                box.classList.remove('undo-flash-panel');
                void box.offsetWidth;
                box.classList.add('undo-flash-panel');
                setTimeout(() => box.classList.remove('undo-flash-panel'), 1000);
            }
        }
        const rows = [
            ...[...jobIds].map(id => jobList.querySelector(`.job-row[data-id="${id}"]`)),
            ...[...groupIds].map(id => jobList.querySelector(`.group-row[data-group="${id}"]`)),
        ].filter(Boolean);
        if (!rows.length) return;
        rows.sort((x, y) => (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
        rows[0].scrollIntoView({ block: 'nearest' });
        const now = performance.now();
        for (const id of jobIds) rowFlash.set(`j${id}`, now);
        for (const id of groupIds) rowFlash.set(`g${id}`, now);
        for (const r of rows) {
            r.style.animationDelay = '';
            r.classList.remove('undo-flash');
            void r.offsetWidth;
            r.classList.add('undo-flash');
        }
        setTimeout(() => {
            for (const [k, t] of rowFlash) if (t === now) rowFlash.delete(k);
            jobList.querySelectorAll('.undo-flash').forEach(r => {
                r.classList.remove('undo-flash');
                r.style.animationDelay = '';
            });
        }, FLASH_MS);
    }
    // Rækker der blinker, huskes – tegnes listen om imens, fortsætter blinket
    const FLASH_MS = 1000;
    const rowFlash = new Map(); // 'j<id>' / 'g<id>' -> starttid
    const flashing = key => rowFlash.has(key) && performance.now() - rowFlash.get(key) < FLASH_MS;
    const flashDelay = key => (flashing(key) ? `animation-delay: -${Math.round(performance.now() - rowFlash.get(key))}ms` : null);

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
    // Fortryd/gentag fører altid derhen, hvor ændringen skete: er det en anden
    // registrering (eller et andet skema), vælges den først. Historikken er en kø,
    // så man altid kommer det rigtige sted hen.
    const sameSet = (set, ids) => set.size === ids.length && ids.every(id => set.has(id));
    function goToEntry(e) {
        const ids = [...new Set((e.changes || [e]).flatMap(c => c.ids))].filter(id => reg.jobs.some(j => j.id === id));
        if (!ids.length) return;
        const shown = views.find(v => sameSet(v.selected, ids));
        if (shown) return activate(shown);
        active.selected = new Set(ids);
        active.anchor = ids[0];
        onSelectionChanged();
        jobList.querySelector(`.job-row[data-id="${ids[0]}"]`)?.scrollIntoView({ block: 'nearest' });
    }
    // Feltet rulles frem, så overskriften (labelen) står lige under den faste header
    // øverst i skemaet – uanset om headeren er foldet ud eller sammen.
    function flashField(key) {
        const v = active;
        const ref = v?.fieldRefs.get(key);
        if (!ref) return;
        const pane = v.pane.getBoundingClientRect();
        const r = ref.wrap.getBoundingClientRect();
        const headerBottom = v.sticky.getBoundingClientRect().bottom;
        if (r.top < headerBottom + 4 || r.bottom > pane.bottom) {
            v.pane.scrollTo({ top: v.pane.scrollTop + (r.top - headerBottom) - 8, behavior: 'smooth' });
        }
        // Feltet blinker kort rødt, så man ser, hvor ændringen skete
        ref.wrap.classList.remove('undo-flash');
        void ref.wrap.offsetWidth;
        ref.wrap.classList.add('undo-flash');
        setTimeout(() => ref.wrap.classList.remove('undo-flash'), 1000);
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
        updateUnhideBtn();
        refreshTool('Navigation');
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
                alignSplit();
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
        const btn = h(
            'button',
            {
                type: 'button',
                class: 'file-preview' + (file.type === 'image' ? ' is-image' : ' is-doc'),
                title: ui.windowed && file.type === 'image' ? 'Klik for at se billedet forstørret – eller træk det ud i sit eget vindue' : 'Klik for at se filen forstørret',
                'aria-label': `Vis filen forstørret: ${job.name}`,
                onclick: () => openViewer(job),
            },
            thumb,
            h('span', { class: 'preview-zoom', 'aria-hidden': 'true', html: icons.search }),
        );
        if (file.type === 'image') btn.addEventListener('pointerdown', e => imagePointerDown(e, job));
        return btn;
    }

    // Vindue baseret gui: billedet kan trækkes ud som et separat vindue (med kryds).
    // Miniaturen på skemaet bliver stående. Vinduet forsvinder kun med krydset, eller
    // når vindue baseret gui slås fra.
    const imageWins = [];
    function imagePointerDown(e, job) {
        if (!ui.windowed || !wm || e.button !== 0 || e.pointerType === 'touch') return;
        const sx = e.clientX;
        const sy = e.clientY;
        let started = false;
        let ghost = null;
        let at = null;
        const move = ev => {
            if (ev.pointerId !== e.pointerId) return;
            if (!started) {
                if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
                started = true;
                ghost = h('div', { class: 'drag-ghost', 'aria-hidden': 'true' }, h('span', { class: 'drag-ghost-name' }, `Billede: ${job.name}`));
                document.body.append(ghost);
                document.body.classList.add('dragging-job');
            }
            ev.preventDefault();
            ghost.style.transform = `translate(${ev.clientX + 14}px, ${ev.clientY + 12}px)`;
            const ws = workspace.getBoundingClientRect();
            const inside = ev.clientX >= ws.left && ev.clientX <= ws.right && ev.clientY >= ws.top && ev.clientY <= ws.bottom;
            at = inside ? { x: ev.clientX - ws.left, y: ev.clientY - ws.top } : null;
            winDrop.textContent = 'Slip for at åbne billedet i et nyt vindue';
            winDrop.hidden = !inside;
            if (inside) {
                winDrop.style.left = `${Math.min(at.x + 12, ws.width - winDrop.offsetWidth - 4)}px`;
                winDrop.style.top = `${Math.min(at.y + 12, ws.height - winDrop.offsetHeight - 4)}px`;
            }
        };
        const up = ev => {
            if (ev.pointerId !== e.pointerId) return;
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            ghost?.remove();
            document.body.classList.remove('dragging-job');
            winDrop.hidden = true;
            winDrop.textContent = 'Slip for at åbne registreringen i et nyt vindue';
            if (!started) return;
            const block = ev2 => {
                ev2.stopPropagation();
                ev2.preventDefault();
            };
            window.addEventListener('click', block, { capture: true, once: true });
            setTimeout(() => window.removeEventListener('click', block, { capture: true }), 0);
            if (ev.type !== 'pointercancel' && at) openImageWindow(job, at);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
    }
    function openImageWindow(job, at) {
        if (!wm || !job.file) return;
        const win = wm.add(h('div', { class: 'image-win' }, fileStage(job.file, job.name)), {
            title: `${job.name} · ${job.id}`,
            rect: { x: at.x - 160, y: at.y - 16, w: 440, h: 380 },
            closable: true,
            closeLabel: 'Luk billedet',
            kind: 'image',
            onClose: w => {
                w.remove();
                imageWins.splice(imageWins.indexOf(w), 1);
            },
        });
        imageWins.push(win);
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
            // Forklar: pop op med en forklaring og et eksempel
            h(
                'button',
                {
                    type: 'button',
                    role: 'menuitem',
                    class: 'field-explain',
                    onclick: () => {
                        closeFieldMenu();
                        explainField(f);
                    },
                },
                h('span', { class: 'icon help-icon', 'aria-hidden': 'true' }, '?'),
                'Forklar',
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

    // Pop op der lukkes med krydset eller ved at klikke udenfor (også brugt af Værktøj-fanens "?")
    function infoPopup(title, body) {
        document.querySelector('.info-overlay')?.remove();
        const prevFocus = document.activeElement;
        const done = () => {
            overlay.remove();
            document.removeEventListener('keydown', onKey, true);
            prevFocus?.focus?.({ preventScroll: true });
        };
        const onKey = e => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                done();
            }
        };
        const closeBtn = h('button', { type: 'button', class: 'info-close', title: 'Luk', 'aria-label': 'Luk', html: icons.close, onclick: done });
        const overlay = h(
            'div',
            { class: 'modal-overlay info-overlay', onmousedown: e => e.target === overlay && done() },
            h('div', { class: 'modal info-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, closeBtn, h('h2', {}, title), body),
        );
        document.body.append(overlay);
        document.addEventListener('keydown', onKey, true);
        closeBtn.focus();
        return overlay;
    }
    function explainField(f) {
        infoPopup(
            f.label,
            h(
                'div',
                { class: 'explain-body' },
                h('p', {}, f.help || 'Ingen forklaring endnu.'),
                f.required ? h('p', { class: 'explain-req' }, 'Feltet er obligatorisk.') : null,
                f.example ? h('div', { class: 'explain-example' }, h('span', { class: 'explain-label' }, 'Eksempel'), h('div', { class: 'explain-value' }, f.example)) : null,
            ),
        );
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
    // Skabelonen og de skjulte felter gemmes lokalt pr. registreringsskema. Er flere
    // markeret, skjules et felt kun hvis det er skjult i dem alle (intet forsvinder).
    let tplState = loadTemplates(user.id);
    const tplById = id => tplState.templates.find(t => t.id === id) || tplState.templates.find(t => t.id === tplState.active) || tplState.templates[0];
    const tplName = t => String(t?.name ?? '').trim() || 'Skabelon uden navn'; // aldrig "null"
    const jobLayouts = loadJobLayouts(user.id, regKey);
    function jobLayout(id) {
        const l = jobLayouts.get(id) || jobLayouts.get('default');
        if (l) return { templateId: tplById(l.templateId).id, hidden: l.hidden };
        const t = tplById(null);
        return { templateId: t.id, hidden: hiddenKeys(t) };
    }
    function viewLayout(v = active) {
        const ids = v ? [...v.selected] : [];
        if (!ids.length) {
            const t = tplById(null);
            return { template: t, hidden: hiddenKeys(t) };
        }
        const lays = ids.map(jobLayout);
        const lead = jobLayout(v.anchor != null && v.selected.has(v.anchor) ? v.anchor : ids[0]);
        const hidden = new Set([...lays[0].hidden].filter(k => lays.every(l => l.hidden.has(k))));
        return { template: tplById(lead.templateId), hidden };
    }
    /** Ændr skabelon/skjulte felter for de markerede registreringer i et skema. */
    function updateLayouts(v, fn) {
        for (const id of v.selected) {
            const cur = jobLayout(id);
            const next = { templateId: cur.templateId, hidden: new Set(cur.hidden) };
            fn(next, id);
            jobLayouts.set(id, next);
        }
        saveJobLayouts(user.id, regKey, jobLayouts);
    }
    const templateSections = (v = active) => {
        const { template, hidden } = viewLayout(v);
        return resolveSections(template, hidden);
    };
    const hiddenFields = (v = active) => templateSections(v).flatMap(s => s.fields.filter(f => f.hidden));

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
        updateLayouts(active, l => l.hidden.add(key));
        rerenderForms();
        toast(`${f.label} er skjult – tryk på øjet i headeren for at vise feltet igen`);
    }
    function unhideFields(keys) {
        updateLayouts(active, l => keys.forEach(k => l.hidden.delete(k)));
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
                            active.jobs().some(j => String(j.fields[f.key] ?? '').trim()) ? h('span', { class: 'drop-note' }, ' · har tekst') : null,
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
        const { template, hidden } = viewLayout();
        const tpl = addTemplate(user.id, { name, base: template, hidden });
        tplState = loadTemplates(user.id);
        updateLayouts(active, l => (l.templateId = tpl.id));
        toast(`Skabelonen “${name}” er gemt – den findes under “Tilføj skabelon”`);
    }

    // Tilføj skabelon: skemaet skjuler de felter, skabelonen angiver
    function toggleTplMenu() {
        if (!tplMenu.hidden) return closeHeadDrops();
        tplState = loadTemplates(user.id);
        const { templates } = tplState;
        const current = viewLayout().template.id;
        const n = active.selected.size;
        tplMenu.replaceChildren(
            n > 1 ? h('p', { class: 'drop-empty' }, `Lægges på de ${n} markerede registreringer`) : null,
            h('div', { class: 'drop-group-title' }, 'Gemte skabeloner'),
            ...templates.map(t => {
                const k = hiddenKeys(t).size;
                return h(
                    'div',
                    { class: 'drop-row' + (t.id === current ? ' current' : '') },
                    h(
                        'button',
                        { type: 'button', role: 'menuitem', class: 'drop-item tpl-apply', 'data-id': t.id, onclick: () => applyTemplate(t) },
                        h('span', { class: 'drop-name' }, tplName(t)),
                        h('span', { class: 'drop-note' }, k ? ` · ${k} skjulte felter` : ' · alle felter'),
                    ),
                    t.builtin
                        ? null
                        : h('button', {
                              type: 'button',
                              role: 'menuitem',
                              class: 'drop-del',
                              title: `Slet skabelonen “${tplName(t)}”`,
                              'aria-label': `Slet skabelonen ${tplName(t)}`,
                              html: icons.trash,
                              onclick: () => removeTemplate(t),
                          }),
                );
            }),
            templates.length < 2 ? h('p', { class: 'drop-empty' }, 'Gem en skabelon med “Gem skabelon”.') : null,
        );
        openHeadDrop(tplMenu, addTplBtn);
    }
    // Lægges på alle de markerede registreringer (skemaer)
    function applyTemplate(t) {
        closeHeadDrops();
        const tpl = tplById(t.id);
        const keys = hiddenKeys(tpl);
        const count = active.selected.size;
        updateLayouts(active, l => {
            l.templateId = tpl.id;
            l.hidden = new Set(keys);
        });
        rerenderForms();
        toast(`Skabelonen “${tplName(tpl)}” er lagt på ${count === 1 ? 'registreringen' : `${count} registreringer`}${keys.size ? ` – ${keys.size} felter er skjult` : ''}`);
    }
    async function removeTemplate(t) {
        closeHeadDrops();
        const ok = await dialog({ kind: 'confirm', title: 'Slet skabelon?', text: `Skabelonen “${tplName(t)}” slettes. Felter der er skjult i skemaerne, forbliver skjult.`, ok: 'Slet', warning: true });
        if (!ok) return;
        deleteTemplate(user.id, t.id);
        tplState = loadTemplates(user.id); // skemaer med den slettede skabelon bruger standarden
        rerenderForms();
        toast(`Skabelonen “${tplName(t)}” er slettet`);
        toggleTplMenu();
    }

    function fieldEl(v, f) {
        const { value, mixed } = valueFor(v, f.key);
        const id = `${v.prefix}-${f.key}`;
        const placeholder = mixed ? MIXED : f.placeholder || '';
        let input;
        let control;
        if (f.date) {
            // Ét felt: ÅÅÅÅ-MM-DD (som Datering på aarhusarkivet.dk: år 1200 til i dag)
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
            control = combobox(visible, f.options, { label: f.label, hidden: input, placeholder: '', arrow: false }); // ingen pil og ingen standardtekst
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
                    v === copy.view && copy.keys.has(f.key) && 'copy-pick',
                    isUnsaved(v, f) && 'unsaved',
                ]
                    .filter(Boolean)
                    .join(' '),
                'data-key': f.key,
            },
            h(
                'label',
                { for: id },
                f.label,
                f.hidden ? h('span', { class: 'hidden-note' }, ' (skjult)') : null,
                h('span', { class: 'unsaved-dot', title: 'Feltet har ændringer, som ikke er gemt' }, h('span', { class: 'sr-only' }, ' (ikke gemt)')),
            ),
            h('div', { class: 'field-box' }, control, clips, dots),
        );

        // Ingen tooltip når musen holdes over feltet (SPEC.md) – forklaringen findes under de tre prikker › Forklar.

        // Kopiér felter: i kopi-tilstand – eller mens Ctrl holdes nede – vælges feltet i
        // stedet for at redigere det. Man kan ikke skrive i feltet, og dropdowns åbnes ikke.
        const copyPick = e => {
            if (!(copy.mode || e.ctrlKey || e.metaKey) || e.target.closest('.field-dots, .field-clip')) return;
            e.preventDefault();
            e.stopPropagation();
            if (e.type !== 'pointerdown' || e.button !== 0) return;
            if (f.auto) return toast('Felter der udfyldes af systemet, kan ikke kopieres');
            toggleCopyField(v, f);
        };
        for (const t of ['pointerdown', 'mousedown', 'click', 'dblclick']) wrap.addEventListener(t, copyPick, true);
        wrap.addEventListener(
            'keydown',
            e => {
                if (!copy.mode || e.target.closest('.field-dots') || e.key === 'Tab' || e.key === 'Escape' || e.ctrlKey || e.metaKey) return;
                e.preventDefault();
                e.stopPropagation();
                if (e.key === ' ' || e.key === 'Enter') toggleCopyField(v, f);
            },
            true,
        );
        wrap.addEventListener('beforeinput', e => copy.mode && e.preventDefault(), true);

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
            if (f.entity && !f.multi) noteEntity(input.value);
            if (wrap.classList.contains('mixed')) {
                wrap.classList.remove('mixed');
                input.placeholder = f.placeholder || '';
            }
            wrap.classList.toggle('filled', isFilled(v, f.key));
            autosize(input);
            if (ui.scrollLock) alignSplit();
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

    // Entiteter der allerede er brugt i registreringen (de foreslås først) – den
    // senest tilføjede entitet står først. reg.recentEntities: navne, nyeste først.
    function noteEntity(name) {
        if (!name) return;
        const n = norm(name);
        reg.recentEntities = [name, ...(reg.recentEntities || []).filter(x => norm(x) !== n)].slice(0, 200);
    }
    function usedEntities(f) {
        const types = new Set(f.entity || []);
        const keys = templateSections()
            .flatMap(s => s.fields)
            .filter(x => x.entity?.some(t => types.has(t)))
            .map(x => x.key);
        const out = new Set();
        for (const j of reg.jobs) for (const k of keys) splitMulti(j.fields[k]).forEach(n => out.add(n));
        const inUse = new Map([...out].map(n => [norm(n), n]));
        const recent = (reg.recentEntities || []).filter(n => inUse.has(norm(n)));
        const seen = new Set(recent.map(norm));
        return [...recent, ...[...out].filter(n => !seen.has(norm(n)))];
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
        if (f.entity && op.add) noteEntity(op.add);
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
            ...templateSections(v).map((sec, i) =>
                h(
                    'section',
                    { class: 'form-section', 'data-sec': sec.id, 'aria-label': sec.title },
                    i > 0 ? h('div', { class: 'section-fade', 'aria-hidden': 'true' }) : null,
                    h('h2', { class: 'section-title' }, sec.title),
                    h('div', { class: 'fields' }, sec.fields.filter(f => !f.hidden || ui.showHidden).map(f => fieldEl(v, f))),
                ),
            ),
        );
        requestAnimationFrame(() => {
            v.form.querySelectorAll('textarea').forEach(autosize);
            alignSplit(); // scroll lock: felterne flugter
        });
        if (v === active) {
            updateUnhideBtn();
            refreshTool('Navigation');
        }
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

    const visibleJobs = () => {
        const q = norm(jobQuery.trim());
        return reg.jobs.filter(j => !q || norm(j.name).includes(q) || String(j.id).includes(q));
    };

    // Registreringer uden gruppe står først; derefter grupperne (mapper, image 14)
    // med deres registreringer under sig.
    const collapsedGroups = new Set();
    const groupOfJob = id => reg.groups.find(g => g.jobIds.includes(id)) || null;
    function renderJobList() {
        const q = norm(jobQuery.trim());
        const match = j => !q || norm(j.name).includes(q) || String(j.id).includes(q);
        const grouped = new Set(reg.groups.flatMap(g => g.jobIds));
        const rows = reg.jobs.filter(j => !grouped.has(j.id) && match(j)).map(j => jobRow(j));
        for (const g of reg.groups) {
            const members = reg.jobs.filter(j => g.jobIds.includes(j.id));
            const nameHit = q && norm(g.name).includes(q);
            const shown = q && !nameHit ? members.filter(match) : members;
            if (q && !nameHit && !shown.length) continue;
            rows.push(groupRow(g, members.length));
            if (!collapsedGroups.has(g.id)) rows.push(...shown.map(j => jobRow(j, g)));
        }
        if (!rows.length) {
            jobList.replaceChildren(h('li', { class: 'job-empty' }, reg.jobs.length ? 'Ingen registreringer matcher.' : 'Der er ingen registreringer endnu. Tryk + for at tilføje en.'));
            return;
        }
        jobList.replaceChildren(...rows);
    }

    function updateRowSelection() {
        jobList.querySelectorAll('.job-row').forEach(li => {
            const on = active.selected.has(Number(li.dataset.id));
            li.classList.toggle('selected', on);
            li.setAttribute('aria-selected', String(on));
        });
        const all = reg.jobs.length > 0 && reg.jobs.every(j => active.selected.has(j.id));
        markAllBtn.title = all ? 'Fjern markeringen fra alle registreringer' : 'Markér alle registreringer';
        markAllBtn.setAttribute('aria-label', markAllBtn.title);
        markAllBtn.setAttribute('aria-pressed', String(all));
    }

    // Ikon 2: markér alle – eller fjern markeringen, hvis alle allerede er markeret
    function toggleMarkAll() {
        const all = reg.jobs.map(j => j.id);
        if (all.length && all.every(id => active.selected.has(id))) active.selected.clear();
        else all.forEach(id => active.selected.add(id));
        if (!active.selected.has(active.anchor)) active.anchor = [...active.selected][0] ?? null;
        onSelectionChanged();
    }

    // Klik: vælg kun dette job.
    // Ctrl+klik: tilføj/fjern jobbet fra markeringen (flere på samme tid).
    // Shift+klik: markér alle jobs mellem det sidst valgte og dette.
    function chooseJob(job, e) {
        const v = active;
        if (e.shiftKey) {
            // Intervallet følger rækkefølgen, som den står i listen (også i grupperne)
            const list = [...jobList.querySelectorAll('.job-row')].map(li => Number(li.dataset.id));
            const a = list.indexOf(v.anchor);
            const b = list.indexOf(job.id);
            if (a < 0 || b < 0) v.selected.add(job.id);
            else for (let i = Math.min(a, b); i <= Math.max(a, b); i++) v.selected.add(list[i]);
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
            if (jobLayouts.has(src.id)) {
                const l = jobLayouts.get(src.id);
                jobLayouts.set(copy.id, { templateId: l.templateId, hidden: new Set(l.hidden) });
                saveJobLayouts(user.id, regKey, jobLayouts);
            }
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

    function jobRow(job, group = null) {
        const nameEl = h('span', { class: 'job-name', title: 'Dobbeltklik for at omdøbe' }, job.name);
        const li = h(
            'li',
            {
                class: 'job-row' + (group ? ' in-group' : '') + (active.selected.has(job.id) ? ' selected' : '') + (hasNote(reg, job) ? ' has-note' : '') + (flashing(`j${job.id}`) ? ' undo-flash' : ''),
                style: flashDelay(`j${job.id}`),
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

    // Er den registrering man trækker markeret, trækkes alle de markerede med
    let dragIds = [];
    function startJobDrag(job, li) {
        dragJob = job.id;
        dragIds = active.selected.has(job.id) ? reg.jobs.filter(j => active.selected.has(j.id)).map(j => j.id) : [job.id];
        dragLi = li;
        for (const id of dragIds) jobList.querySelector(`.job-row[data-id="${id}"]`)?.classList.add('dragging');
        document.body.classList.add('dragging-job');
        getSelection()?.removeAllRanges();
        dragGhost = h(
            'div',
            { class: 'drag-ghost', 'aria-hidden': 'true' },
            h('span', { class: 'drag-ghost-name' }, dragIds.length > 1 ? `${dragIds.length} registreringer` : job.name),
            dragIds.length > 1 ? null : h('span', { class: 'drag-ghost-id' }, job.id),
        );
        document.body.append(dragGhost);
    }

    function clearListDrop() {
        jobList.querySelectorAll('.drop-before, .drop-after, .drop-into').forEach(x => x.classList.remove('drop-before', 'drop-after', 'drop-into'));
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
            const gli = target.closest('.group-row');
            if (gli) {
                // Slip på en mappe: registreringerne lægges i gruppen
                gli.classList.add('drop-into');
                listDrop = { group: gli.dataset.group, into: true };
                return;
            }
            const li = target.closest('.job-row');
            if (li) {
                const r = li.getBoundingClientRect();
                const before = y < r.top + r.height / 2;
                li.classList.add(before ? 'drop-before' : 'drop-after');
                const id = Number(li.dataset.id);
                listDrop = { id, before, group: groupOfJob(id)?.id ?? null };
            } else {
                jobList.classList.add('drop-end');
                listDrop = { end: true, group: null };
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
        const ids = dragIds.length ? dragIds : [id];
        const list = listDrop;
        const where = areaDrop;
        const at = winDropAt;
        endJobDrag();
        if (id == null) return;
        if (list) moveJobs(ids, list);
        else if (at) openJobWindow(id, at);
        else if (where) openSplit(id, where);
    }

    function endJobDrag() {
        dragJob = null;
        clearListDrop();
        dragLi?.classList.remove('dragging');
        dragIds = [];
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

    /**
     * Flyt en eller flere registreringer i listen – evt. ind i (eller ud af) en gruppe.
     * drop: { group, into } (slip på en mappe), { id, before, group } eller { end }.
     */
    function moveJobs(ids, drop) {
        if (drop.into) {
            const g = reg.groups.find(x => x.id === drop.group);
            if (!g || ids.every(id => g.jobIds.includes(id))) return;
            recordList('jobs', `læg i “${g.name}”`, () => setGroup(ids, g.id));
            collapsedGroups.delete(g.id);
            renderJobList();
            toast(`${ids.length === 1 ? 'Registreringen er' : `${ids.length} registreringer er`} lagt i “${g.name}”`);
            return;
        }
        if (!drop.end && ids.includes(drop.id) && ids.length === 1) {
            // Kun ud af/ind i gruppen, ingen flytning
            if ((groupOfJob(drop.id)?.id ?? null) === drop.group) return;
        }
        const rest = orderOf().filter(id => !ids.includes(id));
        let to = drop.end ? rest.length : rest.indexOf(drop.id) + (drop.before ? 0 : 1);
        if (to < 0) to = rest.length;
        const after = [...rest.slice(0, to), ...ids, ...rest.slice(to)];
        const groupChange = ids.some(id => (groupOfJob(id)?.id ?? null) !== drop.group);
        if (sameIds(after, orderOf()) && !groupChange) return;
        const label = ids.length === 1 ? `flyt “${reg.jobs.find(j => j.id === ids[0]).name}”` : `flyt ${ids.length} registreringer`;
        recordList('jobs', label, () => {
            setOrder(after);
            setGroup(ids, drop.group);
        });
        renderJobList();
        views.forEach(renderSticky);
    }
    function setGroup(ids, gid) {
        for (const g of reg.groups) g.jobIds = g.jobIds.filter(id => !ids.includes(id));
        const g = reg.groups.find(x => x.id === gid);
        if (g) g.jobIds = reg.jobs.map(j => j.id).filter(id => g.jobIds.includes(id) || ids.includes(id));
        setDirty();
    }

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
            // Hjælp ligger altid i burgermenuen (image 5) – også når der er plads til fanen
            if (!full && (tab.dataset.tool !== 'Hjælp' || tabs.length === 1) && used + min <= avail + 0.5) used += min;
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

    // Felterne flugter: er et felt højere i det ene skema, får det andet skema luft
    // (margin) over de næste felter, så de samme felter altid står ud for hinanden.
    let alignRaf = 0;
    let aligned = false;
    function alignSplit() {
        cancelAnimationFrame(alignRaf);
        alignRaf = requestAnimationFrame(doAlign);
    }
    cleanups.push(() => cancelAnimationFrame(alignRaf));
    function doAlign() {
        const on = ui.scrollLock && canScrollLock();
        if (aligned) {
            root.querySelectorAll('.field.aligned').forEach(f => {
                f.style.marginTop = '';
                f.classList.remove('aligned');
            });
            aligned = false;
        }
        if (!on) return;
        const [a, b] = views;
        // Position i forhold til starten af det rulbare indhold (headeren øverst kan have forskellig højde)
        const pos = (v, el) => el.getBoundingClientRect().top - v.pane.getBoundingClientRect().top + v.pane.scrollTop;
        for (const [key, ra] of a.fieldRefs) {
            const rb = b.fieldRefs.get(key);
            if (!rb || !ra.wrap.isConnected || !rb.wrap.isConnected) continue;
            const d = Math.round(pos(b, rb.wrap) - pos(a, ra.wrap));
            if (Math.abs(d) < 1) continue;
            const el = d > 0 ? ra.wrap : rb.wrap;
            el.style.marginTop = `${(parseFloat(el.style.marginTop) || 0) + Math.abs(d)}px`;
            el.classList.add('aligned');
            aligned = true;
        }
    }

    // ------------------------------------------------------------ Grupper (mapper i registreringsvinduet)
    // En gruppe er en mappe i listen (image 14) – både ikonet og navnet er fede.
    // Registreringer lægges i gruppen ved at markere dem og trække dem over mappen.
    // Klik på mappen markerer gruppens registreringer (og indsætter de valgte felter,
    // hvis man er ved at kopiere). Dobbeltklik omdøber; højreklik: omdøb eller slet.
    function groupRow(g, n) {
        const collapsed = collapsedGroups.has(g.id);
        const nameEl = h('span', { class: 'group-name' }, g.name);
        const fold = h('button', {
            type: 'button',
            class: 'group-fold',
            title: collapsed ? 'Vis gruppens registreringer' : 'Skjul gruppens registreringer',
            'aria-label': collapsed ? `Vis registreringerne i ${g.name}` : `Skjul registreringerne i ${g.name}`,
            'aria-expanded': String(!collapsed),
            html: icons.folder,
            onclick: e => {
                e.stopPropagation();
                if (collapsed) collapsedGroups.delete(g.id);
                else collapsedGroups.add(g.id);
                renderJobList();
                jobList.querySelector(`.group-row[data-group="${g.id}"]`)?.focus();
            },
        });
        const li = h(
            'li',
            {
                class: 'group-row' + (collapsed ? ' collapsed' : '') + (flashing(`g${g.id}`) ? ' undo-flash' : ''),
                style: flashDelay(`g${g.id}`),
                'data-group': g.id,
                tabindex: '0',
                role: 'option',
                'aria-label': `Gruppe ${g.name}, ${n} ${n === 1 ? 'registrering' : 'registreringer'}`,
                title: n ? 'Klik for at markere gruppens registreringer – dobbeltklik for at omdøbe' : 'Markér registreringer og træk dem hertil for at lægge dem i gruppen',
                onclick: e => {
                    if (e.detail > 1 || e.target.closest('input, .group-fold')) return;
                    clickGroup(g);
                },
                oncontextmenu: e => {
                    if (e.target.closest('input')) return;
                    e.preventDefault();
                    openGroupMenu(g, e.clientX, e.clientY);
                },
                onkeydown: e => {
                    if (e.target !== li) return;
                    if (e.key === 'Enter' || e.key === ' ') (e.preventDefault(), clickGroup(g));
                    else if (e.key === 'F2') renameGroup(g);
                    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                        e.preventDefault();
                        (e.key === 'ArrowDown' ? li.nextElementSibling : li.previousElementSibling)?.focus();
                    }
                },
            },
            fold,
            nameEl,
            h('span', { class: 'group-count' }, n ? String(n) : ''),
        );
        nameEl.addEventListener('dblclick', e => {
            e.stopPropagation();
            renameGroup(g);
        });
        return li;
    }

    function renameGroup(g) {
        const li = jobList.querySelector(`.group-row[data-group="${g.id}"]`);
        const nameEl = li?.querySelector('.group-name');
        if (!nameEl) return;
        const input = h('input', { type: 'text', class: 'job-rename group-rename', value: g.name, 'aria-label': 'Navn på gruppen' });
        let done = false;
        const finish = commit => {
            if (done) return;
            done = true;
            const v = input.value.trim();
            if (commit && v && v !== g.name) recordList('jobs', `omdøb gruppen “${g.name}”`, () => (g.name = v));
            setDirty();
            renderJobList();
            jobList.querySelector(`.group-row[data-group="${g.id}"]`)?.focus();
        };
        input.addEventListener('keydown', e => {
            e.stopPropagation();
            if (e.key === 'Enter') finish(true);
            if (e.key === 'Escape') finish(false);
        });
        input.addEventListener('blur', () => finish(true));
        input.addEventListener('click', e => e.stopPropagation());
        input.addEventListener('dblclick', e => e.stopPropagation());
        nameEl.replaceWith(input);
        input.focus();
        input.select();
    }

    // Ikon 4: ny tom gruppe (eller Ctrl+G / højreklik › Gruppér med de markerede)
    function createGroup(jobIds) {
        let g = null;
        recordList('jobs', 'ny gruppe', () => {
            let n = reg.groups.length + 1;
            while (reg.groups.some(x => x.name === `Gruppe ${n}`)) n++;
            g = { id: `g${Date.now().toString(36)}`, name: `Gruppe ${n}`, jobIds: [] };
            reg.groups.push(g);
            if (jobIds.length) setGroup(jobIds, g.id);
        });
        setDirty();
        renderJobList();
        const row = jobList.querySelector(`.group-row[data-group="${g.id}"]`);
        row?.scrollIntoView({ block: 'nearest' });
        renameGroup(g);
    }
    function groupSelected() {
        const ids = selectedInOrder().map(j => j.id);
        if (!ids.length) return toast('Markér de registreringer, der skal i gruppen');
        createGroup(ids);
    }
    function clickGroup(g) {
        const ids = reg.jobs.filter(j => g.jobIds.includes(j.id)).map(j => j.id);
        if (!ids.length) return toast('Gruppen er tom – markér registreringer og træk dem over mappen');
        active.selected = new Set(ids);
        active.anchor = ids[0];
        onSelectionChanged();
        toast(`${ids.length} ${ids.length === 1 ? 'registrering' : 'registreringer'} i “${g.name}” er markeret`);
    }
    function deleteGroup(g) {
        recordList('jobs', `slet gruppen “${g.name}”`, () => {
            reg.groups = reg.groups.filter(x => x.id !== g.id);
        });
        setDirty();
        renderJobList();
        toast(`Gruppen “${g.name}” er slettet – registreringerne er beholdt`);
    }
    function openGroupMenu(g, x, y) {
        closeRowMenu();
        rowMenu = h(
            'div',
            { class: 'row-menu', role: 'menu', 'aria-label': `Gruppe ${g.name}` },
            h('button', { type: 'button', role: 'menuitem', class: 'group-rename-item', onclick: () => (closeRowMenu(), renameGroup(g)) }, h('span', { class: 'icon', html: icons.pencil }), 'Omdøb gruppe'),
            h('button', { type: 'button', role: 'menuitem', class: 'row-del group-del', onclick: () => (closeRowMenu(), deleteGroup(g)) }, h('span', { class: 'icon', html: icons.close }), 'Slet gruppe'),
        );
        document.body.append(rowMenu);
        rowMenu.style.left = `${Math.max(4, Math.min(x, innerWidth - rowMenu.offsetWidth - 4))}px`;
        rowMenu.style.top = `${Math.max(4, Math.min(y, innerHeight - rowMenu.offsetHeight - 4))}px`;
        rowMenu.querySelector('button').focus();
        rowMenu.addEventListener('keydown', e => e.key === 'Escape' && closeRowMenu());
        removeRowMenu = onOutsideClick([rowMenu], closeRowMenu);
    }

    // ------------------------------------------------------------ Kopiér felter (Værktøj)
    // Tryk på værktøjet ("Kopiér felter" bliver blåt og hedder "Annuller", og en
    // vejledning vises under værktøjerne) -> klik på felterne (blå kant; man kan
    // hverken skrive i dem eller åbne dropdowns) -> Ctrl+C -> markér registreringer
    // i registreringsvinduet -> Ctrl+V. Det kopierede gemmes, så Ctrl+V kan bruges
    // på flere registreringer. Klik væk fra felterne fjerner markeringen af felterne.
    const copy = { mode: false, keys: new Set(), view: null, clip: null }; // clip: key -> kopieret værdi
    let stepsObserver = null;
    cleanups.push(() => stepsObserver?.disconnect());

    function setCopyMode(on) {
        copy.mode = on;
        document.body.classList.toggle('copy-mode', on);
        if (on && document.activeElement?.closest?.('.skema-pane .field')) document.activeElement.blur();
        refreshTool('Værktøj');
    }
    function markCopyFields() {
        for (const v of views) for (const [key, ref] of v.fieldRefs) ref.wrap.classList.toggle('copy-pick', v === copy.view && copy.keys.has(key));
    }
    function unmarkCopyFields() {
        if (!copy.keys.size) return;
        copy.keys.clear();
        markCopyFields();
    }
    function clearCopy() {
        copy.keys.clear();
        copy.clip = null;
        copy.view = null;
        markCopyFields();
        if (copy.mode) setCopyMode(false);
        else refreshTool('Værktøj');
    }
    function toggleCopyField(v, f) {
        if (copy.view !== v) copy.keys.clear();
        copy.view = v;
        if (copy.keys.has(f.key)) copy.keys.delete(f.key);
        else copy.keys.add(f.key);
        if (v !== active) activate(v);
        markCopyFields();
    }
    // Ctrl+C: de markerede felters værdier gemmes (også i udklipsholderen som tekst)
    function copyMarked() {
        const v = copy.view;
        if (!copy.keys.size || !v) {
            toast('Markér først de felter, der skal kopieres');
            return;
        }
        const clip = new Map();
        const skipped = [];
        for (const key of copy.keys) {
            const { value, mixed } = valueFor(v, key);
            if (mixed) skipped.push(fieldDef(key).label);
            else clip.set(key, value);
        }
        if (!clip.size) {
            toast(`${skipped.join(', ')} har forskellige værdier i de markerede registreringer og kan ikke kopieres`);
            return;
        }
        copy.clip = clip;
        const plain = val => (Array.isArray(val) ? val.join(', ') : val ?? '');
        const text = clip.size === 1 ? plain([...clip.values()][0]) : [...clip].map(([k, val]) => `${fieldDef(k).label}: ${plain(val)}`).join('\n');
        navigator.clipboard?.writeText(text).catch(() => {});
        const n = clip.size;
        toast(
            `${n} ${n === 1 ? 'felt' : 'felter'} kopieret – markér registreringerne og tryk Ctrl+V` +
                (skipped.length ? ` (${skipped.join(', ')} har forskellige værdier og blev ikke kopieret)` : ''),
        );
        refreshTool('Værktøj');
    }
    function pasteCopied() {
        const targets = active.jobs();
        if (!copy.clip?.size) {
            toast('Markér først felterne og kopiér dem med Ctrl+C');
            return false;
        }
        if (!targets.length) {
            toast('Markér de registreringer, felterne skal indsættes i');
            return false;
        }
        const now = Date.now();
        const changes = [];
        for (const [key, value] of copy.clip) {
            const before = new Map(targets.map(j => [j.id, j.fields[key] ?? '']));
            for (const j of targets) {
                j.fields[key] = structuredClone(value);
                j.modifiedAt = now;
                changedJobs.add(j.id);
            }
            changes.push({ key, ids: targets.map(j => j.id), before, after: value });
        }
        pushHistory({ changes, t: now });
        for (const v of views) for (const key of copy.clip.keys()) refreshField(v, key, { force: true });
        for (const v of views) updateDateOrderMarks(v);
        setDirty();
        active.lastEdit = now;
        const n = copy.clip.size;
        toast(`${n} ${n === 1 ? 'felt' : 'felter'} indsat i ${targets.length} ${targets.length === 1 ? 'registrering' : 'registreringer'}`);
        return true;
    }

    // Værktøj: værktøjerne er ikoner med navnet i grå tekst under. Forklaringer står
    // bag et lille spørgsmålstegn (pop op). Gitter når der er plads, ellers en kolonne.
    function helpBtn(title, paragraphs) {
        return h(
            'button',
            {
                type: 'button',
                class: 'help-btn',
                title: `Om “${title}”`,
                'aria-label': `Forklaring: ${title}`,
                onclick: e => {
                    e.stopPropagation();
                    infoPopup(title, h('div', { class: 'explain-body' }, paragraphs.map(t => h('p', {}, t))));
                },
            },
            '?',
        );
    }
    function toolTile({ cls, icon, label, title, on = null, disabled = false, onclick, help }) {
        return h(
            'div',
            { class: 'tool-tile' + (disabled ? ' disabled' : '') },
            h(
                'button',
                {
                    type: 'button',
                    class: `tool-tile-btn ${cls}` + (on ? ' on' : ''),
                    'aria-pressed': on == null ? null : String(on),
                    disabled,
                    title,
                    'aria-label': `${label}${title && title !== label ? ` – ${title}` : ''}`,
                    onclick,
                },
                h('span', { class: 'icon', html: icon }),
            ),
            h('div', { class: 'tool-tile-label' }, h('span', { class: 'tool-tile-name' }, label), help ? helpBtn(label, help) : null),
        );
    }
    function toolsEl() {
        const n = hiddenFields().length;
        const canLock = canScrollLock();
        const locked = ui.scrollLock && canLock;
        const grid = h(
            'div',
            { class: 'tool-grid' },
            toolTile({
                cls: 'show-hidden-btn',
                icon: ui.showHidden ? icons.eye : icons.eyeOff, // øje med streg = felterne er skjult
                label: ui.showHidden ? 'Skjul felterne' : 'Vis skjulte felter',
                title: !n ? 'Der er ingen skjulte felter' : ui.showHidden ? 'Skjul felterne igen' : `Vis alle skjulte felter (${n})`,
                on: ui.showHidden,
                disabled: !n,
                onclick: () => {
                    ui.showHidden = !ui.showHidden;
                    views.forEach(renderForm);
                    refreshTool('Værktøj');
                },
                help: [
                    'Viser de felter, der er skjult i skemaet – enten fordi du selv har skjult dem (de tre prikker › Skjul felt), eller fordi skabelonen skjuler dem.',
                    'Øjet med en streg over betyder, at felterne er skjult. Tryk igen for at skjule dem.',
                ],
            }),
            toolTile({
                cls: 'copy-btn',
                icon: icons.copy,
                label: copy.mode ? 'Annuller' : 'Kopiér felter',
                title: copy.mode ? 'Annuller kopiering' : 'Kopiér felter til andre registreringer',
                on: copy.mode,
                onclick: () => {
                    if (copy.mode) return clearCopy();
                    clearCopy();
                    setCopyMode(true);
                },
                help: [
                    'Tryk på “Kopiér felter”, og klik på de felter i skemaet, der skal kopieres – de får en blå kant. Imens kan du ikke skrive i felterne.',
                    'Tryk Ctrl+C for at kopiere felterne. Markér derefter de registreringer i registreringsvinduet, felterne skal ind i, og tryk Ctrl+V.',
                    'Det kopierede huskes, så du kan markere andre registreringer og trykke Ctrl+V igen. Klikker du væk fra felterne, fjernes markeringen af felterne. Tryk “Annuller” eller Esc for at stoppe.',
                    'Genvej: Hold Ctrl nede og klik på felterne – så markeres de på samme måde uden at trykke på værktøjet. Tryk Ctrl+C, markér registreringerne og tryk Ctrl+V.',
                ],
            }),
            toolTile({
                cls: 'scroll-lock-btn',
                icon: icons.scrollLock,
                label: 'Scroll lock',
                title: !canLock ? 'Kan bruges, når to skemaer står ved siden af hinanden (split screen)' : locked ? 'Lås rulningen op igen' : 'Rul de to skemaer samtidig, så felterne flugter',
                on: locked,
                disabled: !canLock,
                onclick: () => {
                    ui.scrollLock = !ui.scrollLock;
                    alignSplit();
                    if (ui.scrollLock) {
                        const other = views.find(x => x !== active);
                        if (other) other.pane.scrollTop = active.pane.scrollTop;
                    }
                    refreshTool('Værktøj');
                    toast(ui.scrollLock ? 'Scroll lock: de to skemaer ruller nu samtidig' : 'Scroll lock er slået fra');
                },
                help: [
                    'Når to skemaer står ved siden af hinanden (split screen), ruller de samtidig, så de samme felter står ud for hinanden.',
                    'Er et felt højere i det ene skema, får det andet skema luft mellem felterne, så felterne altid flugter.',
                    'Træk en registrering over på skemaet for at få to skemaer ved siden af hinanden.',
                ],
            }),
        );
        // Vejledning (image 16): markér felter -> markér registreringer. Lodret, når menuen er smal.
        const steps = copy.mode
            ? h(
                  'div',
                  { class: 'copy-steps', role: 'note', 'aria-label': 'Sådan kopierer du felter' },
                  h('div', { class: 'copy-step' }, h('div', { class: 'copy-step-icon', html: icons.copyStepFields }), h('div', { class: 'copy-step-text' }, 'Markér felter', h('br'), 'Kopiér med Ctrl+C')),
                  h('div', { class: 'copy-step-arrow', html: icons.arrowLong }),
                  h('div', { class: 'copy-step' }, h('div', { class: 'copy-step-icon', html: icons.copyStepRegs }), h('div', { class: 'copy-step-text' }, 'Markér registreringer', h('br'), 'Indsæt med Ctrl+V')),
              )
            : null;
        const status =
            copy.mode && copy.clip?.size
                ? h('p', { class: 'tool-text copy-status' }, `Kopieret: ${[...copy.clip.keys()].map(k => fieldDef(k).label).join(', ')}`)
                : null;
        const panel = h('div', { class: 'tool-panel tool-panel-grid' }, grid, steps, status);
        stepsObserver?.disconnect();
        stepsObserver = null;
        if (steps) {
            stepsObserver = new ResizeObserver(() => placeCopySteps(panel));
            stepsObserver.observe(panel);
        }
        return panel;
    }
    // Vejledningen står midt under "Kopiér felter"-knappen; pilen bliver længere eller
    // kortere, så det passer bedst. Er menuen for smal, står trinene lodret.
    function placeCopySteps(panel) {
        const steps = panel.querySelector('.copy-steps');
        const tile = panel.querySelector('.copy-btn');
        if (!steps || !tile || !panel.isConnected) return;
        steps.style.width = '';
        steps.style.marginLeft = '';
        if (getComputedStyle(steps).flexDirection === 'column') return;
        const base = steps.getBoundingClientRect(); // fuld bredde, ingen forskydning
        if (!base.width) return;
        const t = tile.getBoundingClientRect();
        const cx = t.left + t.width / 2 - base.left;
        const MIN = 420; // pilen er mindst ca. 96 px (som i image 16), når der er plads
        const MAX = 620;
        let width = Math.min(MAX, 2 * Math.min(cx, base.width - cx));
        if (width < MIN) width = Math.min(MIN, base.width);
        const left = Math.max(0, Math.min(cx - width / 2, base.width - width));
        steps.style.width = `${Math.floor(width)}px`;
        steps.style.marginLeft = `${Math.round(left)}px`;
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
        savedFields = snapFields(reg.jobs);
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
        // Kopiér felter: Ctrl+C kopierer de markerede felter, Ctrl+V indsætter dem i de
        // markerede registreringer (tekstfelter uden for skemaet, fx søgning og noter, virker som normalt)
        // Uden værktøjet (felter markeret med Ctrl+klik) virker Ctrl+V kun uden for tekstfelter.
        const inText = e.target.closest?.('input, textarea, [contenteditable="true"]');
        const ownText = inText && !e.target.closest('.skema-pane .field');
        if (!ownText && !document.querySelector('.modal-overlay')) {
            if (k === 'c' && (copy.mode || copy.keys.size)) {
                e.preventDefault();
                copyMarked();
                return;
            }
            if (k === 'v' && (copy.mode || (copy.clip && !inText))) {
                e.preventDefault();
                pasteCopied();
                return;
            }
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

    // Kopiér felter: Esc stopper. Klik væk fra felterne fjerner markeringen af felterne
    // (det kopierede huskes stadig, så det kan indsættes med Ctrl+V).
    const onCopyEsc = e => {
        if (e.key === 'Control' || e.key === 'Meta') document.body.classList.toggle('ctrl-held', e.type === 'keydown');
        if (e.type === 'keydown' && e.key === 'Escape' && (copy.mode || copy.keys.size || copy.clip) && !document.querySelector('.modal-overlay, .viewer-overlay, .field-menu, .row-menu')) clearCopy();
    };
    const onCopyOutside = e => {
        if (!copy.keys.size) return;
        if (e.target.closest?.('.skema-pane .field, .tool-panel-grid, .modal-overlay, .field-menu, .toast')) return;
        unmarkCopyFields();
    };
    const onBlurWin = () => document.body.classList.remove('ctrl-held');
    document.addEventListener('keydown', onCopyEsc);
    document.addEventListener('keyup', onCopyEsc);
    window.addEventListener('blur', onBlurWin);
    document.addEventListener('pointerdown', onCopyOutside, true);
    cleanups.push(() => {
        document.removeEventListener('keydown', onCopyEsc);
        document.removeEventListener('keyup', onCopyEsc);
        window.removeEventListener('blur', onBlurWin);
        document.removeEventListener('pointerdown', onCopyOutside, true);
        document.body.classList.remove('copy-mode', 'ctrl-held', 'moving-win', 'resizing-win');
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
        const label = ui.windowed ? 'Lås vindue baseret view' : 'Åben vindue baseret view';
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
            jobsPanel.insertBefore(listTools, jobList); // ikonerne under den blå overskrift (image 13)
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
            imageWins.splice(0); // billedvinduerne lukkes
            jobsTools.append(listTools); // ikonerne tilbage i den hvide header (image 12)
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

    const onResize = () => {
        views.forEach(v => v.form.querySelectorAll('textarea').forEach(autosize));
        alignSplit();
    };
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

    panelHeadWrap.append(panelHead, h('div', { class: 'jobs-search-wrap' }, jobSearch, h('span', { class: 'icon', html: icons.search })), headMenu);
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
