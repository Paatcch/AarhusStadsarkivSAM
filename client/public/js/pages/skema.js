// Registreringsskema-siden.

import { h, norm, onOutsideClick, today, toast } from '../util.js';
import { icons } from '../icons.js';
import { getRegistration, saveRegistration } from '../store.js';
import { SECTIONS } from '../schema.js';

const TOOLS = ['Navigation', 'Værktøj', 'Noter', 'Opret entitet'];
const EXTRA_TOOLS = ['Historik', 'Filer', 'Hjælp'];

// Huskes mellem besøg på siden.
const ui = { headerCollapsed: false, tool: 'Navigation' };

export function renderSkemaPage(root, { regKey, jobId, user, navigate }) {
    const original = getRegistration(regKey);
    if (!original) {
        root.append(h('div', { class: 'notfound' }, h('p', {}, 'Registreringen blev ikke fundet.'), h('a', { href: '#/' }, 'Tilbage til Aktuelle jobs')));
        return { isDirty: () => false };
    }
    document.title = `SAM – ${original.title}`;

    // Der arbejdes på en kopi; den gemmes først når brugeren trykker gem.
    const reg = structuredClone(original);
    const changedJobs = new Set();
    let dirty = false;
    let jobQuery = '';
    const navOpen = new Set();
    let activeField = null;
    const cleanups = [];

    const firstId = reg.jobs.some(j => j.id === jobId) ? jobId : reg.jobs[0]?.id;
    const selected = new Set(firstId != null ? [firstId] : []);
    const selectedJobs = () => reg.jobs.filter(j => selected.has(j.id));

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

    // 1. ikon lukker siden, 2. gemmer, 3. og 4. gør (endnu) ingenting.
    const saveBtn = toolBtn(icons.save, 'Gem registreringen (Ctrl+S)', save);
    const header = h(
        'div',
        { class: 'skema-header', role: 'toolbar', 'aria-label': 'Registrering' },
        toolBtn(icons.back, 'Luk registreringen og gå til Aktuelle jobs', () => navigate('#/')),
        saveBtn,
        toolBtn(icons.exportDoc, 'Eksportér', () => {}),
        toolBtn(icons.search, 'Find fejl', () => {}, 'Find fejl'),
    );

    // ------------------------------------------------------------ Skema (venstre)
    const sticky = h('div', { class: 'sticky-summary' });
    const form = h('div', { class: 'skema-form' });
    const skemaPane = h('section', { class: 'skema-pane', 'aria-label': 'Registreringsskema' }, sticky, form);

    function renderSticky() {
        const jobs = selectedJobs();
        sticky.classList.toggle('collapsed', ui.headerCollapsed);
        if (!jobs.length) {
            sticky.replaceChildren(h('div', { class: 'sticky-text' }, h('div', { class: 'sticky-name muted' }, 'Intet registreringsjob valgt')));
            updateStickyHeight();
            return;
        }
        const name = jobs.length === 1 ? jobs[0].name : `${jobs.length} registreringsjobs valgt`;
        const ids = jobs.map(j => j.id);
        const idText = ids.length > 12 ? `${ids.slice(0, 12).join(', ')} …` : ids.join(', ');
        const collapseBtn = h('button', {
            type: 'button',
            class: 'sticky-toggle',
            'aria-label': ui.headerCollapsed ? 'Fold oversigten ud' : 'Fold oversigten sammen',
            'aria-expanded': String(!ui.headerCollapsed),
            html: ui.headerCollapsed ? icons.chevronDown : icons.chevronUp,
            onclick: () => {
                ui.headerCollapsed = !ui.headerCollapsed;
                renderSticky();
            },
        });
        if (ui.headerCollapsed) {
            sticky.replaceChildren(collapseBtn, h('div', { class: 'sticky-name' }, name));
        } else {
            // Preview vises altid (grå boks indtil der er rigtige filer), jf. image 5.
            sticky.replaceChildren(
                h('div', { class: 'sticky-text' }, h('h1', { class: 'sticky-name' }, name), h('div', { class: 'sticky-id' }, idText), collapseBtn),
                h('div', { class: 'image-preview', 'aria-label': 'Forhåndsvisning af fil' }, 'Filvisning'),
            );
        }
        updateStickyHeight();
    }

    function updateStickyHeight() {
        requestAnimationFrame(() => skemaPane.style.setProperty('--sticky-h', `${sticky.offsetHeight}px`));
    }

    const fieldRefs = new Map();

    function valueFor(key) {
        const vals = selectedJobs().map(j => j.fields[key] ?? '');
        const mixed = vals.some(v => v !== vals[0]);
        return { value: mixed ? '' : vals[0] ?? '', mixed };
    }

    function autosize(el) {
        if (el.tagName !== 'TEXTAREA') return;
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight + 2}px`;
    }

    function fieldEl(f) {
        const { value, mixed } = valueFor(f.key);
        const id = `f-${f.key}`;
        const placeholder = mixed ? 'forskellig' : f.placeholder || '';
        let input;
        if (f.options) {
            input = h('input', { id, type: 'text', list: `dl-${f.key}`, value, placeholder, autocomplete: 'off' });
        } else {
            input = h('textarea', { id, rows: 1, value, placeholder, spellcheck: 'true' });
            if (!f.multiline) input.addEventListener('keydown', e => e.key === 'Enter' && e.preventDefault());
        }
        if (f.auto) {
            input.readOnly = true;
            input.tabIndex = -1;
        }
        if (f.required) input.setAttribute('aria-required', 'true');

        const wrap = h(
            'div',
            {
                class: ['field', f.size === 'small' ? 'small' : 'large', f.required && 'required', f.auto && 'auto', mixed && 'mixed'].filter(Boolean).join(' '),
                id: `field-${f.key}`,
            },
            h('label', { for: id }, f.label),
            input,
            f.options ? h('datalist', { id: `dl-${f.key}` }, f.options.map(o => h('option', { value: o }))) : null,
        );

        input.addEventListener('input', () => {
            for (const j of selectedJobs()) {
                j.fields[f.key] = input.value;
                changedJobs.add(j.id);
            }
            if (wrap.classList.contains('mixed')) {
                wrap.classList.remove('mixed');
                input.placeholder = f.placeholder || '';
            }
            autosize(input);
            setDirty(true);
        });
        input.addEventListener('focus', () => {
            activeField = f.key;
            markActiveNavField();
        });
        fieldRefs.set(f.key, { wrap, input });
        return wrap;
    }

    function renderForm() {
        fieldRefs.clear();
        if (!selected.size) {
            form.replaceChildren(h('div', { class: 'form-empty' }, 'Vælg et eller flere registreringsjobs i listen til højre for at se skemaet.'));
            return;
        }
        form.replaceChildren(
            ...SECTIONS.map((sec, i) =>
                h(
                    'section',
                    { class: 'form-section', id: `sec-${sec.id}`, 'aria-labelledby': `sec-title-${sec.id}` },
                    i > 0 ? h('div', { class: 'section-fade', 'aria-hidden': 'true' }) : null,
                    h('h2', { class: 'section-title', id: `sec-title-${sec.id}` }, sec.title),
                    h('div', { class: 'fields' }, sec.fields.map(fieldEl)),
                ),
            ),
        );
        requestAnimationFrame(() => form.querySelectorAll('textarea').forEach(autosize));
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
    const jobList = h('ul', { class: 'job-list', role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': 'Registreringsjobs' });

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
                const all = reg.jobs.length > 0 && reg.jobs.every(j => selected.has(j.id));
                headMenu.replaceChildren(
                    h(
                        'button',
                        {
                            type: 'button',
                            onclick: () => {
                                selected.clear();
                                if (!all) reg.jobs.forEach(j => selected.add(j.id));
                                closeHeadMenu();
                                onSelectionChanged();
                                renderJobList();
                            },
                        },
                        all ? 'Fjern markering af alle jobs' : 'Marker alle jobs',
                    ),
                );
                headMenu.hidden = false;
                removeHeadMenu = onOutsideClick([headMenu, panelHead], closeHeadMenu);
            },
        },
        'Registreringsjobs',
    );
    cleanups.push(() => removeHeadMenu?.());

    function renderJobList() {
        const q = norm(jobQuery.trim());
        const jobs = reg.jobs.filter(j => !q || norm(j.name).includes(q) || String(j.id).includes(q));
        if (!jobs.length) {
            jobList.replaceChildren(h('li', { class: 'job-empty' }, 'Ingen registreringsjobs matcher.'));
            return;
        }
        jobList.replaceChildren(...jobs.map(jobRow));
    }

    function jobRow(job) {
        const nameEl = h('span', { class: 'job-name', title: 'Dobbeltklik for at omdøbe' }, job.name);
        const li = h(
            'li',
            {
                class: 'job-row' + (selected.has(job.id) ? ' selected' : ''),
                role: 'option',
                tabindex: '0',
                'aria-selected': String(selected.has(job.id)),
                onclick: e => {
                    if (e.target.closest('input')) return;
                    toggle();
                },
                onkeydown: e => {
                    if (e.target !== li) return;
                    if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault();
                        toggle();
                    } else if (e.key === 'F2') startRename();
                },
            },
            nameEl,
            h('span', { class: 'job-id' }, job.id),
        );
        function toggle() {
            if (selected.has(job.id)) selected.delete(job.id);
            else selected.add(job.id);
            li.classList.toggle('selected', selected.has(job.id));
            li.setAttribute('aria-selected', String(selected.has(job.id)));
            onSelectionChanged();
        }
        function startRename() {
            const input = h('input', { type: 'text', class: 'job-rename', value: job.name, 'aria-label': 'Nyt navn' });
            let done = false;
            const finish = commit => {
                if (done) return;
                done = true;
                const v = input.value.trim();
                if (commit && v && v !== job.name) {
                    job.name = v;
                    changedJobs.add(job.id);
                    setDirty(true);
                    renderSticky();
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

    function onSelectionChanged() {
        renderSticky();
        renderForm();
    }

    // ------------------------------------------------------------ Værktøjer (højre bund)
    const toolTabs = h('div', { class: 'tool-tabs', role: 'tablist' });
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
        toolBody.replaceChildren(ui.tool === 'Navigation' ? navigationEl() : h('div', { class: 'tool-blank', 'aria-label': ui.tool }));
    }

    // Feltet brugeren står i, fremhæves med fed i navigationen.
    function markActiveNavField() {
        toolBody.querySelectorAll('.nav-fields button').forEach(b => b.classList.toggle('active', b.dataset.key === activeField));
    }

    function selectTool(t) {
        ui.tool = t;
        renderTools();
    }

    function navigationEl() {
        return h(
            'ul',
            { class: 'nav-list' },
            SECTIONS.map(sec => {
                const open = navOpen.has(sec.id);
                return h(
                    'li',
                    { class: 'nav-item' + (open ? ' open' : '') },
                    h(
                        'div',
                        { class: 'nav-box' },
                    h(
                        'div',
                        { class: 'nav-head' },
                        h('button', { type: 'button', class: 'nav-title', onclick: () => scrollToSection(sec.id) }, sec.title),
                        h('button', {
                            type: 'button',
                            class: 'nav-toggle',
                            'aria-expanded': String(open),
                            'aria-label': open ? `Fold ${sec.title} sammen` : `Vis felter i ${sec.title}`,
                            html: open ? icons.chevronUp : icons.chevronDown,
                            onclick: () => {
                                if (open) navOpen.delete(sec.id);
                                else navOpen.add(sec.id);
                                renderTools();
                            },
                        }),
                    ),
                    open
                        ? h(
                              'ul',
                              { class: 'nav-fields' },
                              sec.fields.map(f =>
                                  h('li', {}, h('button', { type: 'button', class: f.key === activeField ? 'active' : null, 'data-key': f.key, onclick: () => scrollToField(f.key) }, f.label)),
                              ),
                          )
                        : null,
                    ),
                );
            }),
        );
    }

    function scrollToSection(id) {
        const el = form.querySelector(`#sec-${id}`);
        if (!el) return;
        const title = el.querySelector('.section-title');
        const top = title.getBoundingClientRect().top - skemaPane.getBoundingClientRect().top + skemaPane.scrollTop;
        skemaPane.scrollTo({ top: top - sticky.offsetHeight - 16, behavior: 'smooth' });
    }

    function scrollToField(key) {
        const ref = fieldRefs.get(key);
        if (!ref) return;
        ref.wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
        ref.input.focus({ preventScroll: true });
        ref.wrap.classList.add('flash');
        setTimeout(() => ref.wrap.classList.remove('flash'), 900);
    }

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
        // Opdater de automatisk udfyldte felter uden at miste fokus.
        for (const key of ['opdateringsdato', 'opdateretAf']) {
            const ref = fieldRefs.get(key);
            if (!ref) continue;
            const { value, mixed } = valueFor(key);
            ref.input.value = value;
            ref.input.placeholder = mixed ? 'forskellig' : '';
            ref.wrap.classList.toggle('mixed', mixed);
        }
        toast('Registreringen er gemt');
    }

    const onKey = e => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
            e.preventDefault();
            save();
        }
    };
    document.addEventListener('keydown', onKey);
    cleanups.push(() => document.removeEventListener('keydown', onKey));

    const onResize = () => form.querySelectorAll('textarea').forEach(autosize);
    window.addEventListener('resize', onResize);
    cleanups.push(() => window.removeEventListener('resize', onResize));

    // ------------------------------------------------------------ Opbygning
    root.append(
        header,
        h(
            'div',
            { class: 'workspace' },
            skemaPane,
            h(
                'aside',
                { class: 'side' },
                h('section', { class: 'jobs-panel', 'aria-label': 'Registreringsjobs' }, h('div', { class: 'panel-head-wrap' }, panelHead, h('div', { class: 'jobs-search-wrap' }, jobSearch, h('span', { class: 'icon', html: icons.search })), headMenu), jobList),
                h('section', { class: 'tools-panel', 'aria-label': 'Værktøjer' }, toolTabs, toolBody),
            ),
        ),
    );
    setDirty(false);
    renderSticky();
    renderForm();
    renderJobList();
    renderTools();
    jobList.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });

    return {
        isDirty: () => dirty,
        save,
        destroy: () => cleanups.forEach(fn => fn()),
    };
}
