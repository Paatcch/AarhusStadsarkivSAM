// Indstillinger: profil (navn – kan kun ændres af en administrator) og
// skabeloner for registreringsskemaet.

import { h, toast } from '../util.js';
import { icons } from '../icons.js';
import { loadTemplates, saveTemplates, normalize, fieldDef, newSection, STANDARD_ID } from '../templates.js';

export function renderSettingsPage(root, { user }) {
    document.title = 'SAM – Indstillinger';
    let state = loadTemplates(user.id);
    let selectedId = state.active;
    let work = null; // arbejdskopi af den valgte skabelon
    let dirty = false;

    const page = h('div', { class: 'settings' });
    root.append(page);

    // ------------------------------------------------------------ Profil
    const nameInput = h('input', {
        type: 'text',
        id: 'settings-name',
        class: 'settings-input',
        value: user.name,
        disabled: !user.admin,
        'aria-describedby': 'settings-name-help',
    });
    const profile = h(
        'section',
        { class: 'settings-card', 'aria-labelledby': 'settings-profile' },
        h('h2', { id: 'settings-profile' }, 'Profil'),
        h(
            'div',
            { class: 'settings-row' },
            h('label', { for: 'settings-name' }, 'Navn'),
            nameInput,
            h(
                'p',
                { class: 'settings-help', id: 'settings-name-help' },
                user.admin ? 'Som administrator kan du ændre navnet.' : 'Navnet kan kun ændres af en administrator.',
            ),
        ),
        h('div', { class: 'settings-row' }, h('span', { class: 'settings-label' }, 'ID'), h('span', { class: 'settings-value' }, user.id)),
    );

    // ------------------------------------------------------------ Skabeloner
    const list = h('ul', { class: 'tpl-list', role: 'listbox', 'aria-label': 'Skabeloner' });
    const editor = h('div', { class: 'tpl-editor' });
    const templates = h(
        'section',
        { class: 'settings-card', 'aria-labelledby': 'settings-templates' },
        h('h2', { id: 'settings-templates' }, 'Skabeloner'),
        h(
            'p',
            { class: 'settings-help' },
            'En skabelon bestemmer rækkefølgen af afsnit og felter i registreringsskemaet, hvor mange afsnit der er og hvad de hedder (det er også titlerne i Navigation), og hvilke felter der er skjult. Obligatoriske felter kan ikke skjules.',
        ),
        h('div', { class: 'tpl-layout' }, h('div', { class: 'tpl-side' }, list, h('button', { type: 'button', class: 'btn btn-secondary tpl-new', onclick: newTemplate }, '+ Ny skabelon')), editor),
    );

    page.append(h('h1', { class: 'settings-title' }, 'Indstillinger'), profile, templates);

    const selected = () => state.templates.find(t => t.id === selectedId) || state.templates[0];

    function setDirty(v) {
        dirty = v;
        editor.querySelector('.tpl-save')?.toggleAttribute('disabled', !v);
    }

    function select(id) {
        selectedId = id;
        work = structuredClone(normalize(selected()));
        setDirty(false);
        renderList();
        renderEditor();
    }

    function renderList() {
        list.replaceChildren(
            ...state.templates.map(t =>
                h(
                    'li',
                    {
                        class: 'tpl-item' + (t.id === selectedId ? ' selected' : ''),
                        role: 'option',
                        tabindex: '0',
                        'aria-selected': String(t.id === selectedId),
                        onclick: () => t.id !== selectedId && confirmLeave() && select(t.id),
                        onkeydown: e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), t.id !== selectedId && confirmLeave() && select(t.id)),
                    },
                    h('span', { class: 'tpl-name' }, t.name),
                    t.id === state.active ? h('span', { class: 'tpl-badge' }, 'Bruges') : null,
                ),
            ),
        );
    }

    function confirmLeave() {
        return !dirty || window.confirm('Skabelonen har ændringer, som ikke er gemt. Vil du kassere dem?');
    }

    // Tastatur (i stedet for knapper): Alt+pil op/ned flytter feltet eller afsnittet
    function keyMove(e, arr, i, focusSel) {
        if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || work.builtin) return;
        e.preventDefault();
        const j = i + (e.key === 'ArrowUp' ? -1 : 1);
        if (j < 0 || j >= arr.length) return;
        [arr[i], arr[j]] = [arr[j], arr[i]];
        setDirty(true);
        renderEditor();
        requestAnimationFrame(() => editor.querySelector(focusSel(arr[j]))?.focus());
    }

    function renderEditor() {
        const ro = work.builtin;
        const isActive = work.id === state.active;
        const nameField = h('input', {
            type: 'text',
            class: 'settings-input',
            id: 'tpl-name',
            value: work.name,
            disabled: ro,
            oninput: e => {
                work.name = e.target.value;
                setDirty(true);
            },
        });
        // Felter og afsnit (titlerne i navigationen) flyttes kun ved at trække i dem.
        // Den eneste knap på et felt er skjul/vis.
        const sections = work.sections.map((sec, si) =>
            h(
                'div',
                { class: 'tpl-section', 'data-sec': String(si) },
                h(
                    'div',
                    {
                        class: 'tpl-section-head',
                        onpointerdown: e => !e.target.closest('input, button') && startSectionDrag(e, si),
                    },
                    ro
                        ? null
                        : h('span', {
                              class: 'tpl-grip tpl-section-grip',
                              tabindex: '0',
                              'data-sec-id': sec.id,
                              role: 'button',
                              title: `Træk for at flytte afsnittet ${sec.title} (eller Alt+pil op/ned)`,
                              'aria-label': `Flyt afsnittet ${sec.title} – Alt+pil op/ned`,
                              html: icons.grip,
                              onkeydown: e => keyMove(e, work.sections, si, x => `.tpl-section-grip[data-sec-id="${x.id}"]`),
                          }),
                    h('input', {
                        type: 'text',
                        class: 'settings-input tpl-section-title',
                        value: sec.title,
                        disabled: ro,
                        'aria-label': `Navn på afsnittet ${sec.title}`,
                        oninput: e => {
                            sec.title = e.target.value;
                            setDirty(true);
                        },
                    }),
                    // Antallet af afsnit (= titler i navigationen) kan ændres
                    ro || work.sections.length < 2
                        ? null
                        : h('button', {
                              type: 'button',
                              class: 'tpl-arrow tpl-section-delete',
                              title: `Fjern afsnittet ${sec.title}`,
                              'aria-label': `Fjern afsnittet ${sec.title}`,
                              html: icons.trash,
                              onclick: () => removeSection(si),
                          }),
                ),
                sec.fields.length ? null : h('p', { class: 'settings-help tpl-empty' }, 'Afsnittet har ingen felter endnu. Træk felter hertil.'),
                h(
                    'ul',
                    { class: 'tpl-fields', 'data-sec': String(si) },
                    sec.fields.map((f, fi) => {
                        const def = fieldDef(f.key);
                        return h(
                            'li',
                            {
                                class: 'tpl-field' + (f.hidden ? ' is-hidden' : '') + (ro ? '' : ' draggable'),
                                'data-sec': String(si),
                                'data-index': String(fi),
                                'data-key': f.key,
                                tabindex: ro ? null : '0',
                                title: ro ? null : `Træk for at flytte ${def.label} (eller Alt+pil op/ned)`,
                                onpointerdown: e => !e.target.closest('button') && startFieldDrag(e, si, fi),
                                onkeydown: e => e.target.matches('.tpl-field') && keyMove(e, sec.fields, fi, x => `.tpl-field[data-key="${x.key}"]`),
                            },
                            ro ? null : h('span', { class: 'tpl-grip', 'aria-hidden': 'true', html: icons.grip }),
                            h('span', { class: 'tpl-field-label' }, def.label, def.required ? h('span', { class: 'tpl-req', title: 'Obligatorisk felt' }, ' *') : null),
                            h(
                                'button',
                                {
                                    type: 'button',
                                    class: 'tpl-hide' + (f.hidden ? ' on' : ''),
                                    disabled: ro || def.required,
                                    'aria-pressed': String(!!f.hidden),
                                    title: def.required ? 'Obligatoriske felter kan ikke skjules' : f.hidden ? `Vis ${def.label} igen` : `Skjul ${def.label}`,
                                    onclick: e => {
                                        f.hidden = !f.hidden;
                                        setDirty(true);
                                        renderEditor();
                                        requestAnimationFrame(() => editor.querySelector(`.tpl-field[data-key="${f.key}"] .tpl-hide`)?.focus());
                                    },
                                },
                                h('span', { class: 'icon', html: f.hidden ? icons.eyeOff : icons.eye }),
                                f.hidden ? 'Vis' : 'Skjul',
                            ),
                        );
                    }),
                ),
            ),
        );
        editor.replaceChildren(
            h('div', { class: 'settings-row' }, h('label', { for: 'tpl-name' }, 'Navn på skabelon'), nameField),
            ro ? h('p', { class: 'settings-help' }, 'Standardskabelonen følger SAM-manualen og kan ikke ændres. Lav en ny skabelon for at tilpasse rækkefølge, navne og skjulte felter.') : null,
            h('div', { class: 'tpl-sections' }, sections),
            ro
                ? null
                : h(
                      'button',
                      {
                          type: 'button',
                          class: 'btn btn-ghost tpl-add-section',
                          onclick: () => {
                              work.sections.push(newSection(`Afsnit ${work.sections.length + 1}`));
                              setDirty(true);
                              renderEditor();
                              const inputs = editor.querySelectorAll('.tpl-section-title');
                              inputs[inputs.length - 1]?.select();
                          },
                      },
                      '+ Nyt afsnit',
                  ),
            // Rækkefølge: Slet skabelon, Brug skabelon, Gem skabelon. Kun Gem er blå
            // (lyseblå når der ikke er noget at gemme) – de andre er hvide.
            h(
                'div',
                { class: 'tpl-actions' },
                h(
                    'button',
                    {
                        type: 'button',
                        class: 'btn btn-white tpl-delete',
                        disabled: ro,
                        title: ro ? 'Standardskabelonen kan ikke slettes' : null,
                        onclick: () => {
                            if (!window.confirm(`Vil du slette skabelonen “${work.name}”?`)) return;
                            state.templates = state.templates.filter(t => t.id !== work.id);
                            if (state.active === work.id) state.active = STANDARD_ID;
                            saveTemplates(user.id, state);
                            dirty = false;
                            select(state.active);
                            toast('Skabelonen er slettet');
                        },
                    },
                    'Slet skabelon',
                ),
                h(
                    'button',
                    {
                        type: 'button',
                        class: 'btn btn-white tpl-use',
                        disabled: isActive,
                        onclick: () => {
                            if (dirty && !ro) saveWork();
                            state.active = work.id;
                            saveTemplates(user.id, state);
                            renderList();
                            renderEditor();
                            toast(`Skabelonen “${work.name}” bruges nu i registreringsskemaet`);
                        },
                    },
                    isActive ? 'Bruges nu' : 'Brug skabelon',
                ),
                h('button', { type: 'button', class: 'btn btn-primary tpl-save', disabled: ro || !dirty, title: ro ? 'Standardskabelonen kan ikke ændres' : null, onclick: saveWork }, 'Gem skabelon'),
            ),
        );
    }

    // Auto-rul mens der trækkes: tæt på toppen eller bunden af det synlige område ruller
    // siden (den del af siden der kan rulle – ikke nødvendigvis vinduet). Jo tættere på
    // kanten, jo hurtigere. Bagefter opdateres hvor elementet lander.
    function scrollParent(el) {
        for (let x = el?.parentElement; x; x = x.parentElement) {
            const oy = getComputedStyle(x).overflowY;
            if ((oy === 'auto' || oy === 'scroll') && x.scrollHeight > x.clientHeight) return x;
        }
        return document.scrollingElement;
    }
    function autoScroll(getEvent, after) {
        const scroller = scrollParent(editor);
        const EDGE = 70;
        return setInterval(() => {
            const ev = getEvent();
            if (!ev) return;
            const r = scroller === document.scrollingElement ? { top: 0, bottom: innerHeight } : scroller.getBoundingClientRect();
            const top = Math.max(r.top, 0);
            const bottom = Math.min(r.bottom, innerHeight);
            let dy = 0;
            if (ev.clientY < top + EDGE) dy = -Math.ceil((top + EDGE - ev.clientY) / 4);
            else if (ev.clientY > bottom - EDGE) dy = Math.ceil((ev.clientY - bottom + EDGE) / 4);
            if (!dy) return;
            const before = scroller.scrollTop;
            scroller.scrollTop += Math.max(-24, Math.min(24, dy));
            if (scroller.scrollTop !== before) after();
        }, 16);
    }

    // Felterne flyttes ved at trække i dem (håndtaget til venstre) – også over i et andet afsnit
    function startFieldDrag(e, si, fi) {
        if (e.button !== 0 || work.builtin) return;
        e.preventDefault();
        const row = e.target.closest('.tpl-field');
        const sx = e.clientX;
        const sy = e.clientY;
        let ghost = null;
        let drop = null;
        const marker = h('li', { class: 'tpl-drop-line', 'aria-hidden': 'true' });
        // Siden ruller af sig selv, når feltet trækkes ud mod toppen eller bunden af skærmen
        let lastEv = e;
        const auto = autoScroll(() => ghost && lastEv, () => onMove(lastEv));
        const onMove = ev => {
            lastEv = ev;
            if (!ghost) {
                if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
                ghost = h('div', { class: 'tpl-ghost' }, row.querySelector('.tpl-field-label').textContent);
                document.body.append(ghost);
                document.body.classList.add('dragging-job');
                row.classList.add('dragging');
            }
            ghost.style.left = `${ev.clientX + 12}px`;
            ghost.style.top = `${ev.clientY + 8}px`;
            const el = document.elementFromPoint(ev.clientX, ev.clientY);
            const over = el?.closest('.tpl-field');
            const list = el?.closest('.tpl-fields') || el?.closest('.tpl-section')?.querySelector('.tpl-fields');
            drop = null;
            if (over && over.dataset.sec != null) {
                const r = over.getBoundingClientRect();
                const after = ev.clientY > r.top + r.height / 2;
                drop = { sec: Number(over.dataset.sec), index: Number(over.dataset.index) + (after ? 1 : 0) };
                over.parentNode.insertBefore(marker, after ? over.nextSibling : over);
            } else if (list) {
                drop = { sec: Number(list.dataset.sec), index: work.sections[Number(list.dataset.sec)].fields.length };
                list.append(marker);
            } else {
                // Under det sidste afsnit -> sidst; over det første -> først
                const lists = [...editor.querySelectorAll('.tpl-fields')];
                const firstList = lists[0];
                const lastList = lists[lists.length - 1];
                if (lastList && ev.clientY > lastList.getBoundingClientRect().bottom) {
                    const sec = Number(lastList.dataset.sec);
                    drop = { sec, index: work.sections[sec].fields.length };
                    lastList.append(marker);
                } else if (firstList && ev.clientY < firstList.getBoundingClientRect().top) {
                    drop = { sec: Number(firstList.dataset.sec), index: 0 };
                    firstList.prepend(marker);
                } else marker.remove();
            }
        };
        const onUp = () => {
            clearInterval(auto);
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.removeEventListener('pointercancel', onUp);
            ghost?.remove();
            marker.remove();
            document.body.classList.remove('dragging-job');
            row.classList.remove('dragging');
            if (!ghost || !drop) return;
            let { sec, index } = drop;
            if (sec === si && index > fi) index--;
            if (sec === si && index === fi) return;
            const [f] = work.sections[si].fields.splice(fi, 1);
            work.sections[sec].fields.splice(index, 0, f);
            setDirty(true);
            renderEditor();
            if (sec !== si) toast(`${fieldDef(f.key).label} er flyttet til ${work.sections[sec].title}`);
        };
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onUp);
    }

    // Et afsnit fjernes; dets felter flyttes til afsnittet før (eller efter)
    function removeSection(i) {
        if (work.sections.length < 2) return;
        const [sec] = work.sections.splice(i, 1);
        const target = work.sections[Math.max(0, i - 1)];
        target.fields.push(...sec.fields);
        setDirty(true);
        renderEditor();
        toast(sec.fields.length ? `Afsnittet ${sec.title} er fjernet – felterne er flyttet til ${target.title}` : `Afsnittet ${sec.title} er fjernet`);
    }

    // Afsnittene (navigationens titler) flyttes ved at trække i deres overskrift
    function startSectionDrag(e, si) {
        if (e.button !== 0 || work.builtin) return;
        e.preventDefault();
        const box = e.target.closest('.tpl-section');
        const sx = e.clientX;
        const sy = e.clientY;
        let ghost = null;
        let drop = null;
        const marker = h('div', { class: 'tpl-drop-line tpl-section-drop', 'aria-hidden': 'true' });
        let lastEv = e;
        const auto = autoScroll(() => ghost && lastEv, () => onMove(lastEv));
        const onMove = ev => {
            lastEv = ev;
            if (!ghost) {
                if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
                ghost = h('div', { class: 'tpl-ghost' }, work.sections[si].title || 'Afsnit');
                document.body.append(ghost);
                document.body.classList.add('dragging-job');
                box.classList.add('dragging');
            }
            ghost.style.left = `${ev.clientX + 12}px`;
            ghost.style.top = `${ev.clientY + 8}px`;
            const all = [...editor.querySelectorAll('.tpl-section')];
            let index = all.length;
            for (const [i, el] of all.entries()) {
                const r = el.getBoundingClientRect();
                if (ev.clientY < r.top + r.height / 2) {
                    index = i;
                    break;
                }
            }
            drop = index;
            const list = editor.querySelector('.tpl-sections');
            list.insertBefore(marker, all[index] || null);
        };
        const onUp = () => {
            clearInterval(auto);
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.removeEventListener('pointercancel', onUp);
            ghost?.remove();
            marker.remove();
            document.body.classList.remove('dragging-job');
            box.classList.remove('dragging');
            if (!ghost || drop == null) return;
            let to = drop;
            if (to > si) to--;
            if (to === si) return;
            const [sec] = work.sections.splice(si, 1);
            work.sections.splice(to, 0, sec);
            setDirty(true);
            renderEditor();
        };
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onUp);
    }

    function saveWork() {
        if (!work.name.trim()) {
            toast('Skabelonen skal have et navn');
            return;
        }
        work.name = work.name.trim();
        const clean = normalize(work);
        const i = state.templates.findIndex(t => t.id === work.id);
        state.templates[i] = clean;
        saveTemplates(user.id, state);
        work = structuredClone(clean);
        setDirty(false);
        renderList();
        renderEditor();
        toast('Skabelonen er gemt');
    }

    function newTemplate() {
        if (!confirmLeave()) return;
        const base = normalize(selected());
        const id = `tpl-${Date.now().toString(36)}`;
        let name = `Kopi af ${base.name}`;
        for (let n = 2; state.templates.some(t => t.name === name); n++) name = `Kopi af ${base.name} (${n})`;
        state.templates.push({ ...structuredClone(base), id, name, builtin: false });
        saveTemplates(user.id, state);
        dirty = false;
        select(id);
        editor.querySelector('#tpl-name')?.select();
    }

    select(selectedId);

    return {
        isDirty: () => dirty,
        save: saveWork,
        dialog: { title: 'Vil du gemme skabelonen?', text: 'Skabelonen har ændringer, som ikke er gemt. Hvis du lukker uden at gemme, går ændringerne tabt.' },
    };
}
