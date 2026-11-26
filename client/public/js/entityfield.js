// Felter med entiteter og felter med flere indtastninger.
//
// entityInput: tekstfelt med en rulleliste over entiteterne til feltet (inkl.
//   dem der oprettes under "Opret entitet").
//    - Klik i et tomt felt: alle mulige entiteter for feltet.
//    - Når man skriver: højst 5 forslag. Entiteter der allerede er brugt i
//      registreringen kommer først – men kun hvis det skrevne matcher navnet
//      eller et alias.
//    - Mulighederne viser både entitetens navn og dens alias. Skriver man et
//      alias, gemmes entiteten (navnet).
//    - Listen går altid nedad – den står altid under feltet.
//    - Kun entiteter fra listen kan gemmes (Fejlhåndtering i SPEC.md).
//
// multiField: flere indtastninger i ét felt (Emne og felterne i Omhandler).
//   Hver indtastning står i sin egen grå boks, med et plus til højre (image 11).

import { h } from './util.js';
import { categoryDrop } from './catdrop.js';
import { entitiesOfType, findByName, findByAlias, lastCreatedEntity } from './entities.js';

let uid = 0;
const fold = s => String(s ?? '').trim().toLocaleLowerCase('da');
export const MULTI_SEP = '; ';
export const splitMulti = v =>
    String(v ?? '')
        .split(/\s*;\s*/)
        .map(x => x.trim())
        .filter(Boolean);

/**
 * hidden: skjult <input> med den gemte værdi (enkelt-felt), eller null.
 * onPick(name): kaldes når en entitet vælges (bruges af multiField).
 * priority(): navnene på de entiteter, der allerede er brugt i registreringen.
 */
export function entityInput(hidden, { types, id, label = '', placeholder = '', priority = () => [], onPick = null, onCancel = null } = {}) {
    const listId = `ent-${++uid}`;
    const input = h('input', {
        type: 'text',
        class: 'ent-input',
        autocomplete: 'off',
        spellcheck: 'false',
        role: 'combobox',
        placeholder,
        'aria-autocomplete': 'list',
        'aria-expanded': 'false',
        'aria-controls': listId,
        'aria-label': label || null,
    });
    if (id) input.id = id;
    const list = h('ul', { class: 'combo-list ent-list', id: listId, role: 'listbox', hidden: true, 'aria-label': label ? `Entiteter til ${label}` : 'Entiteter' });
    const hint = h('div', { class: 'ent-hint', 'aria-live': 'polite' });
    const msg = h('div', { class: 'pick-msg', role: 'alert' });
    // "Mente du …?" står lige under feltet – listen åbner under beskeden, så den ikke dækker den
    const wrap = h('div', { class: 'combo ent' }, input, hint, list, hidden, msg);

    let items = [];
    let active = -1;
    let mixed = false;
    let msgTimer = 0;
    let hintTimer = 0;

    function showMsg(text) {
        msg.textContent = text;
        clearTimeout(msgTimer);
        if (text) msgTimer = setTimeout(() => (msg.textContent = ''), 6000);
    }

    // ---------------------------------------------------------------- Forslag
    // Klikker man i feltet (uden at skrive), vises alle entiteterne – også når der står en værdi
    let browsing = false;
    function compute() {
        const q = browsing ? '' : fold(input.value);
        // De brugte entiteter i rækkefølge: den senest tilføjede først
        const rank = new Map(priority().map((n, i) => [fold(n), i]));
        const used = { has: n => rank.has(n) };
        // Rækkefølge: 1) den entitet brugeren lige har oprettet, 2) entiteter brugt i
        // registreringen (senest tilføjet først), 3) alle andre
        const made = lastCreatedEntity();
        const isNew = e => !!made && e.type === made.type && fold(e.name) === fold(made.name);
        const byUse = (a, b) =>
            isNew(b.e) - isNew(a.e) || (a.used && b.used ? rank.get(fold(a.e.name)) - rank.get(fold(b.e.name)) : b.used - a.used);
        const all = entitiesOfType(types);
        if (!q) {
            // Alle mulige entiteter: de brugte først (nyeste først), ellers alfabetisk
            return all
                .map(e => ({ e, used: used.has(fold(e.name)) }))
                .sort((a, b) => byUse(a, b) || a.e.name.localeCompare(b.e.name, 'da'));
        }
        const out = [];
        for (const e of all) {
            const n = fold(e.name);
            let score = -1;
            let viaAlias = null;
            if (n.startsWith(q)) score = 300;
            else if (n.split(/[\s\-/]+/).some(w => w.startsWith(q))) score = 200;
            else if (n.includes(q)) score = 100;
            for (const a of e.aliases || []) {
                const fa = fold(a);
                const s = fa.startsWith(q) ? 150 : fa.split(/[\s\-/]+/).some(w => w.startsWith(q)) ? 120 : fa.includes(q) ? 50 : -1;
                if (s > score) {
                    score = s;
                    viaAlias = a;
                }
            }
            if (score < 0) continue;
            const isUsed = used.has(n);
            out.push({ e, used: isUsed, alias: viaAlias, score });
        }
        return out.sort((a, b) => byUse(a, b) || b.score - a.score || a.e.name.localeCompare(b.e.name, 'da')).slice(0, 5);
    }

    function render() {
        items = compute();
        const current = fold(hidden?.value);
        active = items.length ? Math.max(0, items.findIndex(x => fold(x.e.name) === current)) : -1;
        if (!items.length) {
            list.replaceChildren(h('li', { class: 'combo-empty', role: 'presentation' }, input.value.trim() ? 'Ingen entiteter matcher – opret den under “Opret entitet”' : 'Ingen entiteter'));
            input.removeAttribute('aria-activedescendant');
            return;
        }
        const showType = types.length > 1;
        list.replaceChildren(
            ...items.map((x, i) =>
                h(
                    'li',
                    {
                        id: `${listId}-${i}`,
                        role: 'option',
                        class: 'combo-item ent-item' + (i === active ? ' active' : '') + (x.used ? ' used' : ''),
                        'aria-selected': String(i === active),
                        onmousedown: e => e.preventDefault(),
                        onclick: () => pick(i),
                        onmousemove: () => setActive(i, false),
                    },
                    h('span', { class: 'ent-name' }, x.e.name),
                    x.e.aliases?.length ? h('span', { class: 'ent-alias' + (x.alias ? ' hit' : '') }, ` (${x.e.aliases.join(', ')})`) : null,
                    showType ? h('span', { class: 'ent-type' }, x.e.type) : null,
                ),
            ),
        );
        input.setAttribute('aria-activedescendant', `${listId}-${active}`);
    }

    function setActive(i, scroll = true) {
        if (!items.length) return;
        active = (i + items.length) % items.length;
        list.querySelectorAll('.ent-item').forEach((li, j) => {
            li.classList.toggle('active', j === active);
            li.setAttribute('aria-selected', String(j === active));
        });
        input.setAttribute('aria-activedescendant', `${listId}-${active}`);
        if (scroll) list.children[active]?.scrollIntoView({ block: 'nearest' });
    }

    // "Mente du …?" når der står et alias i feltet
    function updateHint(keep = false) {
        clearTimeout(hintTimer);
        hint.replaceChildren(); // "Mente du …?" er erstattet af alias i mulighederne (SPEC.md)
        return;
        const text = input.value.trim();
        const byAlias = text && !findByName(types, text) ? findByAlias(types, text) : null;
        if (!byAlias) {
            if (!keep) hint.replaceChildren();
            return;
        }
        hint.replaceChildren(
            'Mente du ',
            h(
                'button',
                {
                    type: 'button',
                    class: 'ent-hint-btn',
                    onmousedown: e => e.preventDefault(),
                    onclick: () => choose(byAlias.name),
                },
                `“${byAlias.name}”`,
            ),
            '?',
        );
    }

    // ---------------------------------------------------------------- Åbn / luk
    const isOpen = () => !list.hidden;
    function onScroll(e) {
        if (list.contains(e.target)) return;
        if (document.activeElement !== input) return close();
        place();
    }
    function open() {
        if (input.readOnly || input.disabled) return;
        render();
        list.hidden = false;
        wrap.classList.add('open');
        input.setAttribute('aria-expanded', 'true');
        document.addEventListener('scroll', onScroll, true);
        place();
        if (active >= 0) list.children[active]?.scrollIntoView({ block: 'nearest' });
    }
    function close() {
        document.removeEventListener('scroll', onScroll, true);
        list.hidden = true;
        wrap.classList.remove('open', 'up');
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
    }
    // Listen går kun nedad – den står altid under feltet (SPEC.md)
    function place() {
        wrap.classList.remove('up');
    }

    // ---------------------------------------------------------------- Værdi
    function choose(name) {
        showMsg('');
        hint.replaceChildren();
        close();
        if (onPick) {
            input.value = '';
            onPick(name);
            return;
        }
        mixed = false;
        wrap.classList.remove('mixed');
        input.value = name;
        if (hidden.value !== name) {
            hidden.value = name;
            hidden.dispatchEvent(new Event('input', { bubbles: true }));
        }
    }
    function pick(i) {
        const x = items[i];
        if (x) choose(x.e.name);
    }

    function settle() {
        const text = input.value.trim();
        if (onPick) {
            // Tilføj-feltet i et felt med flere indtastninger
            const hit = findByName(types, text) || findByAlias(types, text);
            if (hit) return choose(hit.name);
            if (text) showMsg(`“${text}” findes ikke som entitet. Opret den under “Opret entitet”.`);
            input.value = '';
            return onCancel?.();
        }
        if (!text) {
            if (mixed) return wrap.render(true);
            return choose('');
        }
        // Kun entiteter fra listen kan gemmes; et alias giver entiteten
        const hit = findByName(types, text) || findByAlias(types, text);
        if (hit) return choose(hit.name);
        showMsg(`“${text}” findes ikke som entitet. Vælg fra listen, eller opret den under “Opret entitet”.`);
        wrap.render(mixed);
    }

    wrap.render = (isMixed = false) => {
        if (!hidden) return;
        mixed = isMixed;
        if (document.activeElement !== input || isMixed) input.value = isMixed ? '' : hidden.value;
        input.placeholder = isMixed ? 'forskellig …' : placeholder;
        wrap.classList.toggle('mixed', isMixed);
    };

    input.addEventListener('focus', () => {
        browsing = true;
        open();
    });
    input.addEventListener('click', () => {
        if (isOpen()) return;
        browsing = true;
        open();
    });
    input.addEventListener('input', () => {
        browsing = false;
        showMsg('');
        updateHint();
        if (document.activeElement === input) open();
    });
    input.addEventListener('blur', () => {
        close();
        updateHint(true);
        settle();
    });
    input.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!isOpen()) return open();
            setActive(active + (e.key === 'ArrowDown' ? 1 : -1));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (isOpen() && active >= 0) pick(active);
            else settle();
        } else if (e.key === 'Escape') {
            if (isOpen()) {
                e.preventDefault();
                e.stopPropagation();
                close();
            } else if (onPick) {
                e.preventDefault();
                e.stopPropagation();
                input.value = '';
                onCancel?.();
            }
        } else if (e.key === 'Tab') close();
    });
    const onEntities = () => isOpen() && render();
    window.addEventListener('entities-changed', onEntities);
    wrap.cleanup = () => window.removeEventListener('entities-changed', onEntities);
    wrap.input = input;
    wrap.render(false);
    return wrap;
}

/**
 * Felt med flere indtastninger (image 11).
 *   hidden: skjult <input>, værdien er indtastningerne adskilt af "; "
 *   adder: { kind: 'category', groups } eller { kind: 'entity', types, priority }
 *   onOp({ add } | { remove }): skemaet ændrer registreringerne (og tegner feltet igen)
 */
export function multiField(hidden, { id, label, adder, onOp }) {
    const chipsEl = h('div', { class: 'chips-list', role: 'list' });
    const mixedEl = h('span', { class: 'chips-mixed' }, 'forskellig …');
    const addBtn = h('button', { type: 'button', class: 'chip chip-add', 'aria-label': `Tilføj ${label.toLocaleLowerCase('da')}`, title: `Tilføj ${label.toLocaleLowerCase('da')}` }, '+');
    if (id) addBtn.id = id;
    const slot = h('div', { class: 'chip-slot' }, addBtn);
    const box = h('div', { class: 'chips', 'aria-label': label }, chipsEl, slot);
    let adderEl = null;
    let mixed = false;

    const display = v => (adder.kind === 'category' && v.includes(' / ') ? v.split(' / ').pop() : v);

    function closeAdder(focusPlus = true) {
        if (!adderEl) return;
        adderEl.cleanup?.();
        adderEl = null;
        slot.replaceChildren(addBtn);
        box.classList.remove('adding');
        if (focusPlus) addBtn.focus();
    }

    function add(value) {
        const v = String(value || '').trim();
        if (!v) return;
        if (!mixed && splitMulti(hidden.value).some(x => fold(x) === fold(v))) return;
        onOp({ add: v });
    }

    function openAdder() {
        if (adderEl) return;
        if (adder.kind === 'category') {
            const tmp = h('input', { type: 'hidden', value: '' });
            let done = false;
            adderEl = categoryDrop(tmp, adder.groups, {
                label,
                placeholder: `${label} …`,
                onFinal: v => {
                    done = true;
                    add(v);
                    closeAdder();
                },
            });
            const inp = adderEl.querySelector('.cat-input');
            inp.setAttribute('aria-label', `Ny ${label.toLocaleLowerCase('da')}`);
            // Lukkes feltet med en overkategori valgt, tilføjes overkategorien
            inp.addEventListener('blur', () =>
                setTimeout(() => {
                    if (!adderEl || done) return;
                    if (tmp.value) add(tmp.value);
                    closeAdder(false);
                }),
            );
            inp.addEventListener('keydown', e => {
                if (e.key === 'Escape' && adderEl.querySelector('.cat-menu')?.hidden) {
                    e.preventDefault();
                    e.stopPropagation();
                    done = true;
                    closeAdder();
                }
            });
        } else {
            adderEl = entityInput(null, {
                types: adder.types,
                label: `Ny ${label.toLocaleLowerCase('da')}`,
                placeholder: `${label} …`,
                priority: adder.priority,
                onPick: name => {
                    add(name);
                    closeAdder();
                },
                onCancel: () => setTimeout(() => closeAdder(false)),
            });
        }
        adderEl.classList.add('chip-adder');
        slot.replaceChildren(adderEl);
        box.classList.add('adding');
        adderEl.querySelector('input:not([type=hidden])').focus();
    }

    // Klik på en indtastning markerer den (lyseblå); Delete eller Backspace fjerner den
    function chipEl(v) {
        const chip = h(
            'span',
            { class: 'chip chip-value', role: 'listitem', tabindex: '0', title: `${v} – markér og tryk Delete for at fjerne`, 'aria-label': `${v} (tryk Delete for at fjerne)`, 'data-value': v },
            h('span', { class: 'chip-text' }, display(v)),
        );
        chip.addEventListener('click', () => chip.focus());
        chip.addEventListener('keydown', e => {
            if (e.key === 'Backspace' || e.key === 'Delete') {
                e.preventDefault();
                const next = chip.nextElementSibling || chip.previousElementSibling;
                onOp({ remove: v });
                (next ? chipsEl.querySelector(`[data-value="${CSS.escape(next.dataset.value)}"]`) : addBtn)?.focus();
            }
        });
        return chip;
    }

    box.render = (isMixed = false) => {
        mixed = isMixed;
        box.classList.toggle('mixed', isMixed);
        const vals = isMixed ? [] : splitMulti(hidden.value);
        chipsEl.replaceChildren(...(isMixed ? [mixedEl] : vals.map(chipEl)));
        box.classList.toggle('empty', !vals.length && !isMixed);
    };

    addBtn.addEventListener('click', openAdder);
    // Klik på et tomt sted i feltet: tilføj
    box.addEventListener('click', e => {
        if (e.target === box || e.target === chipsEl) openAdder();
    });
    box.append(hidden);
    box.render(false);
    box.cleanup = () => adderEl?.cleanup?.();
    return box;
}
