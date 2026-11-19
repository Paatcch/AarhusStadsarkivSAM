// Registreringsskema-siden.
//
// Venstre: ét eller to skemaer (split screen, når et job trækkes over på skemaet).
// Højre: Registreringsjobs (øverst) og værktøjer (nederst). Listen og værktøjerne
// gælder altid det aktive skema (tynd mørkeblå kant når der er to).

import { h, norm, onOutsideClick, today, toast } from '../util.js';
import { icons } from '../icons.js';
import { getRegistration, saveRegistration, canOpenRegistration, markJobsOpened } from '../store.js';
import { spellField, closeSpellMenu, setSpellContext } from '../spell.js';
import { combobox } from '../combo.js';
import { dateField, formatDisplayDate } from '../date.js';
import { activeTemplate, resolveSections, hiddenCount, fieldDef } from '../templates.js';
import { notesPanel, hasNote } from '../notes.js';
import { fileStage, FILE_CHANNEL } from '../filedoc.js';

const TOOLS = ['Navigation', 'Værktøj', 'Noter', 'Opret entitet'];
// Fanerne fra SPEC.md. Kun Navigation og Noter har (endnu) funktionalitet.
const EXTRA_TOOLS = ['Grupper', 'Hjælp'];
const STACKED = '(max-width: 760px)'; // samme grænse som i style.css

// Huskes mellem besøg på siden.
const ui = { headerCollapsed: false, tool: 'Navigation', toolsRatio: null, sideW: null, sideH: null, split: 0.5, showHidden: false };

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
    const changedJobs = new Set();
    let dirty = false;
    let jobQuery = '';
    const cleanups = [];

    const views = [];
    let active = null;

    // ------------------------------------------------------------ Header (hvid bjælke)
    function setDirty(v) {
        dirty = v;
        saveBtn.classList.toggle('dirty', v);
        saveBtn.title = v ? 'Gem registreringen (Ctrl+S) – der er ændringer, som ikke er gemt' : 'Gem registreringen (Ctrl+S)';
    }

    function toolBtn(icon, label, onclick, text) {
        return h(
            'button',
            { type: 'button', class: 'tool-icon' + (text ? ' with-text' : ''), title: label, 'aria-label': text ? null : label, onclick },
            h('span', { class: 'icon', html: icon }),
            text || null,
        );
    }

    // 1. ikon lukker siden, 2. gemmer, 3. og 4. gør (endnu) ingenting,
    // 5. fortryder (Ctrl+Z) og 6. gentager (Ctrl+Y) ændringer i felterne.
    // Efter en lodret streg: fortryd/gentag af rækkefølgen i jobs-listen og Sortér.
    const saveBtn = toolBtn(icons.save, 'Gem registreringen (Ctrl+S)', save);
    const undoBtn = toolBtn(icons.undo, 'Fortryd ændring i felterne (Ctrl+Z)', () => undoField());
    const redoBtn = toolBtn(icons.redo, 'Gentag ændring i felterne (Ctrl+Y)', () => redoField());
    const orderUndoBtn = toolBtn(icons.orderUndo, 'Fortryd ændring af rækkefølgen i Registreringsjobs', () => undoOrder());
    const orderRedoBtn = toolBtn(icons.orderRedo, 'Gentag ændring af rækkefølgen i Registreringsjobs', () => redoOrder());
    const sortBtn = toolBtn(icons.sort, 'Sortér registreringsjobs', () => toggleSortMenu(), 'Sortér');
    undoBtn.classList.add('hist-undo');
    redoBtn.classList.add('hist-redo');
    orderUndoBtn.classList.add('order-undo');
    orderRedoBtn.classList.add('order-redo');
    sortBtn.classList.add('sort-btn');
    sortBtn.setAttribute('aria-haspopup', 'true');
    sortBtn.setAttribute('aria-expanded', 'false');
    const sortMenu = h('div', { class: 'sort-menu', role: 'menu', hidden: true });
    // Headeren er delt i to: skemaets knapper til venstre, og lige over
    // Registreringsjobs-listen knapperne til listen (fortryd/gentag rækkefølge og
    // Sortér) – hvid baggrund, adskilt fra skemaets knapper med en lodret streg.
    const header = h(
        'div',
        { class: 'skema-header' },
        h(
            'div',
            { class: 'skema-tools', role: 'toolbar', 'aria-label': 'Registrering' },
            toolBtn(icons.back, 'Luk registreringen og gå til Aktuelle jobs', () => navigate('#/')),
            saveBtn,
            toolBtn(icons.exportDoc, 'Eksportér', () => {}),
            toolBtn(icons.search, 'Find fejl', () => {}, 'Find fejl'),
            undoBtn,
            redoBtn,
        ),
        h(
            'div',
            { class: 'jobs-tools', role: 'toolbar', 'aria-label': 'Registreringsjobs' },
            orderUndoBtn,
            orderRedoBtn,
            h('div', { class: 'sort-wrap' }, sortBtn, sortMenu),
        ),
    );

    // ------------------------------------------------------------ Fortryd / gentag
    // Felter: hver ændring husker værdierne før og efter for de berørte jobs.
    // Hurtige tastetryk i samme felt samles til én ændring.
    const fieldHist = { undo: [], redo: [] };
    const orderHist = { undo: [], redo: [] };
    const sameIds = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

    function updateHistoryButtons() {
        undoBtn.disabled = !fieldHist.undo.length;
        redoBtn.hidden = !fieldHist.redo.length; // vises først når man har fortrudt
        orderUndoBtn.disabled = !orderHist.undo.length;
        orderRedoBtn.disabled = !orderHist.redo.length; // altid synlig, men inaktiv uden noget at gentage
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

    function applyField(entry, which) {
        for (const id of entry.ids) {
            const job = reg.jobs.find(j => j.id === id);
            if (!job) continue;
            job.fields[entry.key] = which === 'before' ? entry.before.get(id) ?? '' : entry.after;
            job.modifiedAt = Date.now();
            changedJobs.add(id);
        }
        for (const v of views) refreshField(v, entry.key, { force: true });
        setDirty(true);
    }
    function undoField() {
        const e = fieldHist.undo.pop();
        if (!e) return;
        e.open = false;
        applyField(e, 'before');
        fieldHist.redo.push(e);
        updateHistoryButtons();
        flashField(e.key);
    }
    function redoField() {
        const e = fieldHist.redo.pop();
        if (!e) return;
        applyField(e, 'after');
        fieldHist.undo.push(e);
        updateHistoryButtons();
        flashField(e.key);
    }
    function flashField(key) {
        const ref = active.fieldRefs.get(key);
        if (!ref) return;
        ref.wrap.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        ref.wrap.classList.add('flash');
        setTimeout(() => ref.wrap.classList.remove('flash'), 700);
    }

    // Rækkefølge: gemmer hele rækkefølgen før hver ændring (flyt eller sortér).
    const orderOf = () => reg.jobs.map(j => j.id);
    function setOrder(ids) {
        const byId = new Map(reg.jobs.map(j => [j.id, j]));
        reg.jobs = ids.map(id => byId.get(id)).filter(Boolean);
        setDirty(true);
        renderJobList();
    }
    function recordOrder(before) {
        orderHist.undo.push(before);
        orderHist.redo = [];
        updateHistoryButtons();
    }
    function undoOrder() {
        const prev = orderHist.undo.pop();
        if (!prev) return;
        orderHist.redo.push(orderOf());
        setOrder(prev);
        updateHistoryButtons();
    }
    function redoOrder() {
        const next = orderHist.redo.pop();
        if (!next) return;
        orderHist.undo.push(orderOf());
        setOrder(next);
        updateHistoryButtons();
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
                h('p', { class: 'sort-help' }, 'Vælg et eller flere felter. Jobs med samme værdi kommer efter hinanden; jobs uden værdi i felterne kommer sidst. Ellers sorteres der efter ID.'),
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
        recordOrder(before);
        setOrder(after);
        toast(`Sorteret efter ${label}`);
    }

    // ------------------------------------------------------------ Skemaer (venstre)
    const area = h('div', { class: 'skema-area' });
    const dropZone = h('div', { class: 'drop-zone', hidden: true }, h('span', {}, 'Slip for at åbne jobbet i et nyt skema'));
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
        const split = views.length > 1;
        area.replaceChildren(...(split ? [views[0].el, paneSplit, views[1].el] : [views[0].el]), dropZone);
        area.classList.toggle('split', split);
        area.style.setProperty('--split', pct(ui.split));
        views.forEach(v => v.el.classList.toggle('active', v === active));
    }

    function activate(v) {
        if (active === v) return;
        active = v;
        views.forEach(x => x.el.classList.toggle('active', x === v));
        updateRowSelection();
        markActiveNavField();
        broadcast();
        if (ui.tool === 'Noter') renderToolBody();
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
        if (ui.tool === 'Noter') renderToolBody();
    }

    // Lukkes et skema, bevares ændringerne (som når man skifter job) – de gemmes med Gem.
    function closeView(v) {
        if (views.length < 2) return;
        closeSpellMenu();
        views.splice(views.indexOf(v), 1);
        active = views[0];
        layout();
        updateRowSelection();
        markActiveNavField();
        broadcast();
        if (ui.tool === 'Noter') renderToolBody();
    }

    function renderView(v) {
        renderSticky(v);
        renderForm(v);
    }

    function renderSticky(v) {
        const jobs = v.jobs();
        v.sticky.classList.toggle('collapsed', v.collapsed);
        if (!jobs.length) {
            v.sticky.replaceChildren(h('div', { class: 'sticky-text' }, h('div', { class: 'sticky-name muted' }, 'Intet registreringsjob valgt')));
            return;
        }
        const name = jobs.length === 1 ? jobs[0].name : `${jobs.length} registreringsjobs valgt`;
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
            title: 'Åbn filen i et nyt vindue (følger det job du står på)',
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
        ref.input.placeholder = mixed ? 'forskellig' : f.placeholder || '';
        ref.wrap.classList.toggle('mixed', mixed);
        ref.wrap.classList.toggle('filled', isFilled(v, key));
        autosize(ref.input);
        ref.control.spellRender?.();
        ref.control.dateRender?.(mixed);
    }

    // Skabelonen (Indstillinger › Skabeloner) bestemmer afsnit, rækkefølge og skjulte felter.
    const template = activeTemplate(user.id);
    const templateSections = () => resolveSections(template);

    function fieldEl(v, f) {
        const { value, mixed } = valueFor(v, f.key);
        const id = `${v.prefix}-${f.key}`;
        const placeholder = mixed ? 'forskellig' : f.placeholder || '';
        let input;
        let control;
        if (f.date) {
            // Ét felt: dag-måned-år (som Datering på aarhusarkivet.dk: år 1200 til i dag)
            input = h('input', { type: 'hidden', value });
            control = dateField(input, { id, mixed, required: f.required });
        } else if (f.options) {
            input = h('input', { id, type: 'text', value, placeholder, spellcheck: 'false' });
            control = combobox(input, f.options, { label: f.label });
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
        if (f.required && !f.date) input.setAttribute('aria-required', 'true');

        const wrap = h(
            'div',
            {
                class: ['field', f.size === 'small' ? 'small' : 'large', f.required && 'required', f.auto && 'auto', mixed && 'mixed', isFilled(v, f.key) && 'filled', f.hidden && 'was-hidden']
                    .filter(Boolean)
                    .join(' '),
                'data-key': f.key,
            },
            h('label', { for: id }, f.label, f.hidden ? h('span', { class: 'hidden-note' }, ' (skjult i skabelonen)') : null),
            control,
        );

        input.addEventListener('input', () => {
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
            setDirty(true);
            // Det andet skema viser måske de samme jobs.
            for (const o of views) if (o !== v && [...o.selected].some(x => ids.has(x))) refreshField(o, f.key);
        });
        wrap.addEventListener('focusin', () => {
            v.activeField = f.key;
            markActiveNavField();
        });
        wrap.addEventListener('focusout', closeFieldEntry); // næste ændring bliver et nyt fortryd-trin
        v.fieldRefs.set(f.key, { wrap, input, control, f });
        return wrap;
    }

    function renderForm(v) {
        closeSpellMenu();
        v.fieldRefs.clear();
        if (!v.selected.size) {
            v.form.replaceChildren(h('div', { class: 'form-empty' }, 'Vælg et eller flere registreringsjobs i listen til højre for at se skemaet.'));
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
        'aria-label': 'Søg i registreringsjobs',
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
            'Registreringsjobs. Klik vælger ét job, Ctrl+klik vælger flere, Shift+klik vælger alle jobs i et interval. Træk et job for at flytte det, eller over på skemaet for at åbne det ved siden af.',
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
                // "Marker alle jobs" altid; "Fjern markering fra alle jobs" kun når mindst ét er markeret.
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
                        'Marker alle jobs',
                    ),
                    active.selected.size
                        ? h(
                              'button',
                              {
                                  type: 'button',
                                  onclick: () => {
                                      active.selected.clear();
                                      closeHeadMenu();
                                      onSelectionChanged();
                                  },
                              },
                              'Fjern markering fra alle jobs',
                          )
                        : null,
                );
                headMenu.hidden = false;
                removeHeadMenu = onOutsideClick([headMenu, panelHead], closeHeadMenu);
            },
        },
        'Registreringsjobs',
    );
    cleanups.push(() => removeHeadMenu?.());

    const visibleJobs = () => {
        const q = norm(jobQuery.trim());
        return reg.jobs.filter(j => !q || norm(j.name).includes(q) || String(j.id).includes(q));
    };

    function renderJobList() {
        const jobs = visibleJobs();
        if (!jobs.length) {
            jobList.replaceChildren(h('li', { class: 'job-empty' }, 'Ingen registreringsjobs matcher.'));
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
        if (ui.tool === 'Noter') renderToolBody();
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

    // Lille note-ikon på jobs med en note (egen eller fælles)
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
                draggable: 'true',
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
                ondragstart: e => startJobDrag(e, job, li),
                ondragend: endJobDrag,
            },
            nameEl,
            h('span', { class: 'job-note-mark', title: 'Har en note', 'aria-label': 'Har en note', html: icons.note }),
            h('span', { class: 'job-id' }, job.id),
        );
        function startRename() {
            const input = h('input', { type: 'text', class: 'job-rename', value: job.name, 'aria-label': 'Nyt navn' });
            let done = false;
            li.draggable = false;
            const finish = commit => {
                if (done) return;
                done = true;
                li.draggable = true;
                const v = input.value.trim();
                if (commit && v && v !== job.name) {
                    job.name = v;
                    job.modifiedAt = Date.now();
                    changedJobs.add(job.id);
                    setDirty(true);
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
    let dragJob = null;
    let listDrop = null;

    function startJobDrag(e, job, li) {
        dragJob = job.id;
        e.dataTransfer.effectAllowed = 'copyMove';
        e.dataTransfer.setData('text/plain', `${job.id} ${job.name}`);
        li.classList.add('dragging');
        document.body.classList.add('dragging-job');
    }

    function clearListDrop() {
        jobList.querySelectorAll('.drop-before, .drop-after').forEach(x => x.classList.remove('drop-before', 'drop-after'));
        jobList.classList.remove('drop-end');
        listDrop = null;
    }

    function endJobDrag() {
        dragJob = null;
        clearListDrop();
        jobList.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging'));
        document.body.classList.remove('dragging-job');
        hideDropZone();
    }

    jobList.addEventListener('dragover', e => {
        if (dragJob == null) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        clearListDrop();
        const li = e.target.closest('.job-row');
        if (li) {
            const r = li.getBoundingClientRect();
            const before = e.clientY < r.top + r.height / 2;
            li.classList.add(before ? 'drop-before' : 'drop-after');
            listDrop = { id: Number(li.dataset.id), before };
        } else {
            jobList.classList.add('drop-end');
            listDrop = { end: true };
        }
    });
    jobList.addEventListener('dragleave', e => {
        if (!jobList.contains(e.relatedTarget)) clearListDrop();
    });
    jobList.addEventListener('drop', e => {
        if (dragJob == null || !listDrop) return;
        e.preventDefault();
        if (listDrop.end) moveJob(dragJob, null, false);
        else moveJob(dragJob, listDrop.id, listDrop.before);
        endJobDrag();
    });

    /** Flyt et job i listen. ID'et ændres ikke – kun rækkefølgen. */
    function moveJob(id, targetId, before) {
        if (id === targetId) return;
        recordOrder(orderOf());
        const from = reg.jobs.findIndex(j => j.id === id);
        const [job] = reg.jobs.splice(from, 1);
        let to = targetId == null ? reg.jobs.length : reg.jobs.findIndex(j => j.id === targetId) + (before ? 0 : 1);
        reg.jobs.splice(to, 0, job);
        setDirty(true);
        renderJobList();
        views.forEach(renderSticky);
    }

    // Slip et job på skemaet -> split screen.
    let areaDrop = null;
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
    area.addEventListener('dragover', e => {
        if (dragJob == null) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        const a = area.getBoundingClientRect();
        if (views.length === 1) {
            const vertical = isVertical();
            const first = vertical ? e.clientY < a.top + a.height / 2 : e.clientX < a.left + a.width / 2;
            areaDrop = first ? 'before' : 'after';
            const half = vertical
                ? { left: a.left, width: a.width, top: first ? a.top : a.top + a.height / 2, height: a.height / 2 }
                : { top: a.top, height: a.height, left: first ? a.left : a.left + a.width / 2, width: a.width / 2 };
            showDropZone(half);
        } else {
            const target = views.find(v => v.el.contains(e.target)) || active;
            areaDrop = target;
            showDropZone(target.el.getBoundingClientRect());
        }
    });
    area.addEventListener('dragleave', e => {
        if (!area.contains(e.relatedTarget)) hideDropZone();
    });
    area.addEventListener('drop', e => {
        if (dragJob == null || !areaDrop) return;
        e.preventDefault();
        const id = dragJob;
        const where = areaDrop;
        endJobDrag();
        openSplit(id, where);
    });

    // ------------------------------------------------------------ Værktøjer (højre bund)
    const toolTabs = h('div', { class: 'tool-tabs', role: 'tablist', title: 'Træk op eller ned for at ændre størrelsen' });
    const toolBody = h('div', { class: 'tool-body', role: 'tabpanel' });
    const burgerMenu = h('div', { class: 'burger-menu', hidden: true });
    let removeBurger = null;
    const closeBurger = () => {
        burgerMenu.hidden = true;
        removeBurger?.();
        removeBurger = null;
    };
    cleanups.push(() => removeBurger?.());

    function renderTools() {
        const burgerActive = EXTRA_TOOLS.includes(ui.tool);
        const burger = h('button', {
            type: 'button',
            class: 'tool-tab burger' + (burgerActive ? ' active' : ''),
            'aria-label': 'Flere værktøjer',
            'aria-haspopup': 'true',
            html: icons.menu,
            onclick: () => {
                if (!burgerMenu.hidden) return closeBurger();
                burgerMenu.replaceChildren(
                    ...EXTRA_TOOLS.map(t =>
                        h('button', { type: 'button', class: t === ui.tool ? 'active' : '', onclick: () => (closeBurger(), selectTool(t)) }, t),
                    ),
                );
                burgerMenu.hidden = false;
                removeBurger = onOutsideClick([burgerMenu, burger], closeBurger);
            },
        });
        toolTabs.replaceChildren(
            ...TOOLS.map(t =>
                h(
                    'button',
                    {
                        type: 'button',
                        role: 'tab',
                        'aria-selected': String(t === ui.tool),
                        class: 'tool-tab' + (t === ui.tool ? ' active' : ''),
                        onclick: () => selectTool(t),
                    },
                    t,
                ),
            ),
            h('div', { class: 'burger-wrap' }, burger, burgerMenu),
        );
        renderToolBody();
    }

    let notesEl = null;
    function renderToolBody() {
        notesEl?.cleanup?.();
        notesEl = null;
        if (ui.tool === 'Navigation') return toolBody.replaceChildren(navigationEl());
        if (ui.tool === 'Noter') {
            notesEl = notesPanel({
                reg,
                jobs: active.jobs(),
                onChange: ({ marksChanged }) => {
                    setDirty(true);
                    const now = Date.now();
                    active.jobs().forEach(j => (j.modifiedAt = now));
                    if (marksChanged) updateNoteMarks();
                },
                onSelectJobs: ids => {
                    active.selected = new Set(ids);
                    active.anchor = ids[0];
                    onSelectionChanged();
                },
            });
            return toolBody.replaceChildren(notesEl);
        }
        if (ui.tool === 'Værktøj') return toolBody.replaceChildren(toolsEl());
        toolBody.replaceChildren(h('div', { class: 'tool-blank', 'aria-label': ui.tool }));
    }

    // Værktøj: vis de felter, som den valgte skabelon skjuler (skabelonen ændres ikke).
    function toolsEl() {
        const n = hiddenCount(template);
        const link = h('a', { href: '#/indstillinger', class: 'tool-link' }, 'Rediger skabeloner under Indstillinger');
        if (!n) {
            return h(
                'div',
                { class: 'tool-panel' },
                h('h3', { class: 'tool-heading' }, 'Skjulte felter'),
                h('p', { class: 'tool-text' }, `Skabelonen “${template.name}” skjuler ingen felter.`),
                link,
            );
        }
        return h(
            'div',
            { class: 'tool-panel' },
            h('h3', { class: 'tool-heading' }, 'Skjulte felter'),
            h(
                'p',
                { class: 'tool-text' },
                ui.showHidden
                    ? `De ${n} felter, som skabelonen “${template.name}” skjuler, vises nu i skemaet (markeret med “skjult i skabelonen”).`
                    : `Skabelonen “${template.name}” skjuler ${n} ${n === 1 ? 'felt' : 'felter'}.`,
            ),
            h(
                'button',
                {
                    type: 'button',
                    class: 'btn ' + (ui.showHidden ? 'btn-ghost' : 'btn-primary') + ' show-hidden-btn',
                    'aria-pressed': String(ui.showHidden),
                    onclick: () => {
                        ui.showHidden = !ui.showHidden;
                        views.forEach(renderForm);
                        renderToolBody();
                    },
                },
                ui.showHidden ? 'Skjul felterne igen' : `Vis alle skjulte felter (${n})`,
            ),
            link,
        );
    }

    // Feltet brugeren står i (i det aktive skema), fremhæves med fed i navigationen.
    function markActiveNavField() {
        toolBody.querySelectorAll('.nav-fields button').forEach(b => b.classList.toggle('active', b.dataset.key === active?.activeField));
    }

    function selectTool(t) {
        ui.tool = t;
        renderTools();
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
        ref.input.focus({ preventScroll: true });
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
        'aria-label': 'Træk for at ændre størrelsen på Registreringsjobs og værktøjsmenuen',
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
            if (el === toolTabs && e.target.closest('.burger-menu')) return;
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
        const d = today();
        for (const j of reg.jobs) {
            if (!changedJobs.has(j.id)) continue;
            j.fields.opdateringsdato = d;
            j.fields.opdateretAf = user.id;
        }
        changedJobs.clear();
        saveRegistration(structuredClone(reg));
        setDirty(false);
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

    panelHeadWrap.append(panelHead, h('div', { class: 'jobs-search-wrap' }, jobSearch, h('span', { class: 'icon', html: icons.search })), headMenu);
    toolsPanel.append(grip, toolTabs, toolBody);
    side.append(sideSplit, h('section', { class: 'jobs-panel', 'aria-label': 'Registreringsjobs' }, panelHeadWrap, jobList), toolsPanel);
    workspace.append(area, side);
    root.append(header, workspace);
    applySizes();
    layout();
    setDirty(false);
    renderView(first);
    renderJobList();
    renderTools();
    broadcast();
    updateHistoryButtons();
    noteOpened(first);
    jobList.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });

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
        for (const job of reg.jobs) {
            const old = savedJobs.get(job.id);
            const changes = [];
            if (!old) {
                out.push({ title: `${job.name} (ID ${job.id})`, changes: [], note: 'Nyt registreringsjob.' });
                continue;
            }
            if (old.name !== job.name) changes.push({ label: 'Jobnavn', before: old.name, after: job.name });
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
        const groupText = groups => (groups || []).map(g => `Job ${g.jobIds.join(', ')}: ${text(g.html)}`).join(' · ');
        const ga = groupText(saved.noteGroups);
        const gb = groupText(reg.noteGroups);
        if (ga !== gb) out.push({ title: 'Fælles noter', changes: [{ label: 'Fælles noter', before: ga, after: gb }] });
        const oa = saved.jobs.map(j => j.id).join(', ');
        const ob = reg.jobs.map(j => j.id).join(', ');
        if (oa !== ob) out.push({ title: 'Rækkefølge i Registreringsjobs', changes: [{ label: 'Rækkefølge (ID)', before: oa, after: ob }] });
        return out;
    }

    return {
        isDirty: () => dirty,
        save,
        getChanges,
        destroy: () => cleanups.forEach(fn => fn()),
    };
}
