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

    function move(arr, i, d) {
        const j = i + d;
        if (j < 0 || j >= arr.length) return;
        [arr[i], arr[j]] = [arr[j], arr[i]];
        setDirty(true);
        renderEditor();
        // Behold fokus på den flyttede knap
        requestAnimationFrame(() => editor.querySelector(`[data-focus="${d < 0 ? 'up' : 'down'}-${arr[j].key || arr[j].id}"]`)?.focus());
    }

    function arrowBtns(arr, i, label, key) {
        return h(
            'span',
            { class: 'tpl-arrows' },
            h('button', { type: 'button', class: 'tpl-arrow', 'data-focus': `up-${key}`, title: `Flyt ${label} op`, 'aria-label': `Flyt ${label} op`, html: icons.chevronUp, disabled: i === 0 || work.builtin, onclick: () => move(arr, i, -1) }),
            h('button', { type: 'button', class: 'tpl-arrow', 'data-focus': `down-${key}`, title: `Flyt ${label} ned`, 'aria-label': `Flyt ${label} ned`, html: icons.chevronDown, disabled: i === arr.length - 1 || work.builtin, onclick: () => move(arr, i, 1) }),
        );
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
        const sections = work.sections.map((sec, si) =>
            h(
                'div',
                { class: 'tpl-section' },
                h(
                    'div',
                    { class: 'tpl-section-head' },
                    h('input', {
                        type: 'text',
                        class: 'settings-input tpl-section-title',
                        value: sec.title,
                        disabled: ro,
                        'aria-label': `Navn på afsnittet ${sec.title}`,
                        oninput: e => {
                            sec.title = e.target.value;
                            setDirty(true);
                            // Navnet står også i "Afsnit"-listerne ud for felterne
                            editor.querySelectorAll('.tpl-move').forEach(s => s.options[si] && (s.options[si].textContent = sec.title || 'Afsnit'));
                        },
                    }),
                    arrowBtns(work.sections, si, `afsnittet ${sec.title}`, sec.id),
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
                sec.fields.length ? null : h('p', { class: 'settings-help tpl-empty' }, 'Afsnittet har ingen felter endnu. Flyt felter hertil med “Afsnit” ud for et felt.'),
                h(
                    'ul',
                    { class: 'tpl-fields' },
                    sec.fields.map((f, fi) => {
                        const def = fieldDef(f.key);
                        const id = `tpl-hide-${f.key}`;
                        return h(
                            'li',
                            { class: 'tpl-field' + (f.hidden ? ' is-hidden' : '') },
                            h('span', { class: 'tpl-field-label' }, def.label, def.required ? h('span', { class: 'tpl-req', title: 'Obligatorisk felt' }, ' *') : null),
                            work.sections.length > 1
                                ? h(
                                      'select',
                                      {
                                          class: 'tpl-move',
                                          disabled: ro,
                                          title: 'Flyt feltet til et andet afsnit',
                                          'aria-label': `Afsnit for ${def.label}`,
                                          onchange: e => moveToSection(si, fi, Number(e.target.value)),
                                      },
                                      work.sections.map((s, i) => h('option', { value: String(i), selected: i === si ? 'selected' : null }, s.title || 'Afsnit')),
                                  )
                                : null,
                            h(
                                'label',
                                { class: 'tpl-hide', for: id, title: def.required ? 'Obligatoriske felter kan ikke skjules' : '' },
                                h('input', {
                                    type: 'checkbox',
                                    id,
                                    checked: f.hidden,
                                    disabled: ro || def.required,
                                    onchange: e => {
                                        f.hidden = e.target.checked;
                                        setDirty(true);
                                        e.target.closest('.tpl-field').classList.toggle('is-hidden', f.hidden);
                                    },
                                }),
                                ' Skjul',
                            ),
                            arrowBtns(sec.fields, fi, def.label, f.key),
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
            h(
                'div',
                { class: 'tpl-actions' },
                ro ? null : h('button', { type: 'button', class: 'btn btn-primary tpl-save', disabled: !dirty, onclick: saveWork }, 'Gem skabelon'),
                h(
                    'button',
                    {
                        type: 'button',
                        class: 'btn btn-secondary tpl-use',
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
                    isActive ? 'Bruges nu' : 'Brug denne skabelon',
                ),
                ro
                    ? null
                    : h(
                          'button',
                          {
                              type: 'button',
                              class: 'btn btn-ghost tpl-delete',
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
            ),
        );
    }

    function moveToSection(from, fieldIndex, to) {
        if (from === to || !work.sections[to]) return;
        const [f] = work.sections[from].fields.splice(fieldIndex, 1);
        work.sections[to].fields.push(f);
        setDirty(true);
        renderEditor();
        toast(`${fieldDef(f.key).label} er flyttet til ${work.sections[to].title}`);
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
