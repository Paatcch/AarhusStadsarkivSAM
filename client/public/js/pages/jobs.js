// "Aktuelle jobs" – forsiden.

import { h, norm, onOutsideClick, toast } from '../util.js';
import { icons } from '../icons.js';
import { getRegistrations, canOpenRegistration } from '../store.js';

const TABS = [
    { id: 'mine', label: 'Mine Registreringsjobs' },
    { id: 'alle', label: 'Alle Registreringsjobs' },
    { id: 'korrektur', label: 'Korrektur' },
];

const COLUMNS = [
    { key: 'title', label: 'Titel' },
    { key: 'created', label: 'Oprettet' },
    { key: 'id', label: 'ID' },
    { key: 'owner', label: 'Ejer' },
    { key: 'jobs', label: 'Antal registreringer', short: 'Antal' },
    { key: 'locked', label: 'Låst', icon: true },
];

const MAX_JOB_HITS = 5;

// Sidens tilstand huskes, så den er uændret når man vender tilbage fra et skema.
const state = {
    tab: 'mine',
    sort: { key: 'title', dir: 1 },
    query: '',
    owners: '',
    expanded: new Set(),
    selected: null,
};

export function renderJobsPage(root, { user, navigate }) {
    const regs = getRegistrations();
    let removeOutside = null;

    // Efter "Opret" eller "Genåbn registreringsseddel": vis og markér registreringen.
    const ny = (location.hash.match(/[?&]ny=([^&]+)/) || [])[1];
    let justCreated = null;
    if (ny) {
        justCreated = regs.find(r => r.key === decodeURIComponent(ny)) || null;
        if (justCreated) {
            state.tab = justCreated.owner === user.id ? 'mine' : 'alle';
            state.selected = justCreated.key;
            state.query = '';
            state.owners = '';
            if (justCreated.group) state.expanded.add(justCreated.group);
            setTimeout(() => {
                root.querySelector(`.tr[data-key="${CSS.escape(justCreated.key)}"]`)?.scrollIntoView({ block: 'center' });
                toast(justCreated.reopened ? `Registreringsseddel ${justCreated.id} er genåbnet` : `Registreringsseddel ${justCreated.id} er oprettet`);
            });
        }
        history.replaceState(null, '', '#/');
    }

    // ------------------------------------------------------------ Søgning og filter
    const searchInput = h('input', {
        type: 'search',
        class: 'search-input',
        placeholder: 'Søg',
        'aria-label': 'Søg i registreringsjobs og deres registreringer',
        value: state.query,
        oninput: e => {
            state.query = e.target.value;
            renderBody();
        },
    });

    const filterLabel = h('span', { class: 'filter-label' });
    const filterBtn = h(
        'button',
        { class: 'filter-btn', type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false' },
        filterLabel,
        h('span', { class: 'icon', html: icons.chevronDown }),
    );
    const ownerInput = h('input', {
        type: 'text',
        class: 'filter-input',
        id: 'owner-filter',
        placeholder: 'fx CJK, TNK',
        autocomplete: 'off',
        value: state.owners,
        oninput: e => {
            state.owners = e.target.value;
            updateFilterLabel();
            renderBody();
        },
    });
    const knownOwners = [...new Set(regs.map(r => r.owner))].sort();
    const filterPanel = h(
        'div',
        { class: 'filter-panel', hidden: true },
        h('label', { for: 'owner-filter', class: 'filter-title' }, 'Ejer'),
        h('p', { class: 'filter-help' }, 'Skriv initialerne på de ejere, du vil se registreringer fra.'),
        ownerInput,
        h(
            'div',
            { class: 'filter-chips' },
            knownOwners.map(o =>
                h('button', { type: 'button', class: 'chip', onclick: () => toggleOwner(o) }, o),
            ),
        ),
        h('button', { type: 'button', class: 'filter-clear', onclick: () => setOwners('') }, 'Ryd filter'),
    );

    function parseOwners() {
        return state.owners
            .split(/[\s,;]+/)
            .map(s => s.trim().toUpperCase())
            .filter(Boolean);
    }
    function setOwners(v) {
        state.owners = v;
        ownerInput.value = v;
        updateFilterLabel();
        renderBody();
    }
    function toggleOwner(o) {
        const list = parseOwners();
        setOwners((list.includes(o) ? list.filter(x => x !== o) : [...list, o]).join(', '));
    }
    function updateFilterLabel() {
        const list = parseOwners();
        filterLabel.textContent = list.length ? `Ejer: ${list.join(', ')}` : 'Alle ejere';
        filterBtn.classList.toggle('active', list.length > 0);
        filterPanel.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', list.includes(c.textContent)));
    }
    function closeFilter() {
        filterPanel.hidden = true;
        filterBtn.setAttribute('aria-expanded', 'false');
        removeOutside?.();
        removeOutside = null;
    }
    filterBtn.addEventListener('click', () => {
        if (!filterPanel.hidden) return closeFilter();
        filterPanel.hidden = false;
        filterBtn.setAttribute('aria-expanded', 'true');
        ownerInput.focus();
        removeOutside = onOutsideClick([filterPanel, filterBtn], closeFilter);
    });
    updateFilterLabel();

    // ------------------------------------------------------------ Faner
    const tabBar = h(
        'div',
        { class: 'tabs', role: 'tablist' },
        TABS.map(t =>
            h(
                'button',
                {
                    class: 'tab' + (t.id === state.tab ? ' active' : ''),
                    role: 'tab',
                    type: 'button',
                    'aria-selected': String(t.id === state.tab),
                    onclick: () => {
                        state.tab = t.id;
                        state.selected = null;
                        tabBar.querySelectorAll('.tab').forEach((b, i) => {
                            const on = TABS[i].id === t.id;
                            b.classList.toggle('active', on);
                            b.setAttribute('aria-selected', String(on));
                        });
                        renderBody();
                    },
                },
                t.label,
            ),
        ),
    );

    // ------------------------------------------------------------ Tabel
    const head = h('div', { class: 'thead', role: 'row' });
    const body = h('div', { class: 'tbody', role: 'rowgroup' });

    function renderHead() {
        head.replaceChildren(
            ...COLUMNS.map(c => {
                const active = state.sort.key === c.key;
                return h(
                    'button',
                    {
                        type: 'button',
                        role: 'columnheader',
                        class: 'th' + (active ? ' active' : ''),
                        'aria-sort': active ? (state.sort.dir > 0 ? 'ascending' : 'descending') : 'none',
                        title: `Sortér efter ${c.label.toLowerCase()}`,
                        onclick: () => {
                            state.sort = active ? { key: c.key, dir: -state.sort.dir } : { key: c.key, dir: defaultDir(c.key) };
                            renderHead();
                            renderBody();
                        },
                    },
                    c.icon ? h('span', { class: 'icon', html: icons.lockFilled, 'aria-label': c.label }) : c.short ? h('span', { class: 'th-label', 'data-short': c.short, 'aria-label': c.label }, h('span', { class: 'th-long' }, c.label), h('span', { class: 'th-short', 'aria-hidden': 'true' }, c.short)) : c.label,
                    active && !c.icon ? h('span', { class: 'sort-arrow icon', html: state.sort.dir > 0 ? icons.chevronUp : icons.chevronDown }) : null,
                );
            }),
        );
    }

    function renderBody() {
        const entries = buildEntries();
        body.replaceChildren();
        if (!entries.length) {
            body.append(h('div', { class: 'empty' }, state.query || parseOwners().length ? 'Ingen registreringsjobs matcher din søgning.' : 'Der er ingen registreringsjobs her.'));
            return;
        }
        for (const e of entries) {
            if (e.type === 'group') body.append(groupEl(e));
            else body.append(...regRows(e.reg, e.hits, false));
        }
        const rows = body.querySelectorAll('.tr');
        rows[0]?.classList.add('first');
        rows[rows.length - 1]?.classList.add('last');
    }

    // Låste registreringer kan kun åbnes af ejeren.
    function canOpen(reg) {
        return canOpenRegistration(reg, user);
    }
    function openReg(reg, jobId) {
        if (!canOpen(reg)) {
            toast(`Registreringen er låst. Kun ejeren (${reg.owner}) kan åbne den.`);
            return;
        }
        navigate(`#/registrering/${encodeURIComponent(reg.key)}${jobId != null ? `/${jobId}` : ''}`);
    }

    function cells(values) {
        return values.map((v, i) => h('div', { class: 'td' + (i === 0 ? ' td-title' : ''), role: 'cell' }, v));
    }

    function lockCell(locked) {
        return locked ? h('span', { class: 'icon lock', html: icons.lock, title: 'Låst', 'aria-label': 'Låst' }) : '';
    }

    function regRows(reg, hits, child) {
        const row = h(
            'div',
            {
                class: 'tr' + (child ? ' child' : '') + (state.selected === reg.key ? ' selected' : ''),
                role: 'row',
                tabindex: '0',
                'data-key': reg.key,
                onclick: () => select(reg.key),
                title: canOpen(reg) ? null : `Låst – kun ejeren (${reg.owner}) kan åbne registreringen`,
                ondblclick: () => openReg(reg),
                onkeydown: e => e.key === 'Enter' && openReg(reg),
            },
            cells([reg.title, reg.created, reg.id, reg.owner, reg.jobs.length, lockCell(reg.locked)]),
        );
        const out = [row];
        if (hits && hits.length) {
            for (const job of hits.slice(0, MAX_JOB_HITS)) {
                out.push(
                    h(
                        'div',
                        {
                            class: 'tr job-hit',
                            role: 'row',
                            tabindex: '0',
                            title: 'Dobbeltklik for at åbne registreringen',
                            ondblclick: () => openReg(reg, job.id),
                            onkeydown: e => e.key === 'Enter' && openReg(reg, job.id),
                        },
                        cells([h('span', {}, h('span', { class: 'hit-mark' }, 'Registrering'), job.name), '', `#${job.id}`, '', '', '']),
                    ),
                );
            }
            if (hits.length > MAX_JOB_HITS) {
                out.push(h('div', { class: 'tr job-hit more', role: 'row' }, cells([`+ ${hits.length - MAX_JOB_HITS} flere registreringer matcher`, '', '', '', '', ''])));
            }
        }
        return out;
    }

    function groupEl(g) {
        const open = state.expanded.has(g.title) || g.forceOpen;
        const toggle = h('button', {
            type: 'button',
            class: 'group-toggle icon',
            'aria-expanded': String(open),
            'aria-label': open ? `Fold ${g.title} sammen` : `Fold ${g.title} ud`,
            html: open ? icons.chevronUp : icons.chevronDown,
            onclick: e => {
                e.stopPropagation();
                if (open) state.expanded.delete(g.title);
                else state.expanded.add(g.title);
                renderBody();
            },
        });
        const headRow = h('div', { class: 'tr group-head', role: 'row' }, toggle, cells([g.title, '', '', '', '', '']));
        const wrap = h('div', { class: 'group' + (open ? ' open' : '') }, headRow);
        if (open) for (const c of g.children) wrap.append(...regRows(c.reg, c.hits, true));
        return wrap;
    }

    function select(key) {
        state.selected = key;
        body.querySelectorAll('.tr[data-key]').forEach(r => r.classList.toggle('selected', r.dataset.key === key));
    }

    // ------------------------------------------------------------ Data
    function inTab(r) {
        if (state.tab === 'korrektur') return r.status === 'korrektur';
        // Færdige registreringer (efter korrektur) vises ikke – de kan genåbnes via Registreringssedler.
        if (r.status !== 'aktiv') return false;
        // "Alle registreringer" viser både brugerens egne og andres.
        return state.tab === 'mine' ? r.owner === user.id : true;
    }

    function search(r) {
        const q = norm(state.query.trim());
        if (!q) return { ok: true, hits: null };
        const titleHit = norm(r.title).includes(q) || norm(r.group).includes(q) || norm(r.id).includes(q);
        const hits = r.jobs.filter(j => norm(j.name).includes(q) || String(j.id) === q || Object.values(j.fields).some(v => norm(v).includes(q)));
        return { ok: titleHit || hits.length > 0, hits };
    }

    function buildEntries() {
        const owners = parseOwners();
        const groups = new Map();
        const entries = [];
        for (const r of regs) {
            if (!inTab(r)) continue;
            if (owners.length && !owners.includes(r.owner.toUpperCase())) continue;
            const { ok, hits } = search(r);
            if (!ok) continue;
            const item = { reg: r, hits };
            if (r.group) {
                if (!groups.has(r.group)) {
                    const g = { type: 'group', title: r.group, children: [], forceOpen: false };
                    groups.set(r.group, g);
                    entries.push(g);
                }
                const g = groups.get(r.group);
                g.children.push(item);
                if (state.query.trim()) g.forceOpen = true;
            } else {
                entries.push({ type: 'single', reg: r, hits });
            }
        }
        for (const g of groups.values()) g.children.sort((a, b) => cmpText(a.reg.title, b.reg.title));
        const { key, dir } = state.sort;
        return entries.sort((a, b) => dir * cmp(key, sortValue(a, key), sortValue(b, key)) || cmpText(entryTitle(a), entryTitle(b)));
    }

    // ------------------------------------------------------------ Opbygning
    root.append(
        h(
            'div',
            { class: 'jobs-top' },
            h(
                'div',
                { class: 'toolbar-row' },
                h('div', { class: 'search' }, searchInput, h('span', { class: 'icon search-icon', html: icons.search })),
                h('div', { class: 'filter' }, filterBtn, filterPanel),
            ),
        ),
        h('div', { class: 'tabs-band' }, tabBar),
        h('section', { class: 'table', role: 'table', 'aria-label': 'Registreringsjobs' }, head, body),
    );
    renderHead();
    renderBody();

    return {
        isDirty: () => false,
        destroy: () => removeOutside?.(),
    };
}

// ---------------------------------------------------------------- Sortering

function defaultDir(key) {
    return key === 'created' || key === 'jobs' || key === 'locked' ? -1 : 1;
}

function entryTitle(e) {
    return e.type === 'group' ? e.title : e.reg.title;
}

function idNumber(id) {
    return Number(String(id).replace(/\D/g, '')) || 0;
}

function sortValue(e, key) {
    const regs = e.type === 'group' ? e.children.map(c => c.reg) : [e.reg];
    switch (key) {
        case 'title':
            return entryTitle(e);
        case 'created':
            return regs.map(r => r.created).sort().at(-1);
        case 'id':
            return Math.min(...regs.map(r => idNumber(r.id)));
        case 'owner':
            return regs[0].owner;
        case 'jobs':
            return regs.reduce((n, r) => n + r.jobs.length, 0);
        case 'locked':
            return regs.every(r => r.locked) ? 1 : 0;
    }
    return '';
}

function cmpText(a, b) {
    return String(a).localeCompare(String(b), 'da', { sensitivity: 'base', numeric: true });
}

function cmp(key, a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return cmpText(a, b);
}
