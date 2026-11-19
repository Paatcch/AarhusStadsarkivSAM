// Kategori-rulleliste (image 8, 9 og 10) til Indholdstype, Emne, Tilgængelighed
// og Brug af materiale (Ophavsretsstatus).
//
//  - Ingen pil: listen åbner af sig selv, når man klikker/går ind i feltet.
//  - Overkategorierne vises i to kolonner. Har en kategori underkategorier,
//    står der en grå " /" efter den.
//  - Vælges en overkategori, står der "Overkategori / …" i feltet (image 9), og
//    listen viser underkategorierne. Vælges en underkategori, står der
//    "Overkategori / Underkategori" (image 10).
//  - Vælg med musen, eller gå rundt i listen med Tab (eller piletasterne) og
//    vælg med Enter. Skriver man, markeres det bedste match (fx "Man" ->
//    "Manuskripter"), som vælges med Enter.
//  - Listen forsvinder, når feltet rulles ud af syne, og kommer igen når det er
//    synligt – hvis markøren stadig står i feltet.
//
//   const el = categoryDrop(hidden, groups, { id, label, placeholder })
//   groups: [[overkategori, [underkategorier…]], …]
//   hidden: <input type=hidden>, som bærer den gemte værdi og sender 'input'.

import { h } from './util.js';
import { fuzzyScore } from './combo.js';

let uid = 0;
const SEP = ' / ';
const fold = s => s.toLocaleLowerCase('da');

export function categoryDrop(hidden, groups, { id, label, placeholder = '', onFinal = null } = {}) {
    const listId = `cat-${++uid}`;
    const parents = groups.map(([p, c = []]) => ({ text: p, parent: p, children: c }));
    const byParent = new Map(parents.map(p => [fold(p.text), p]));
    // De eneste tilladte værdier (Fejlhåndtering i SPEC.md): "Kategori" og "Kategori / Underkategori"
    const valid = new Map(parents.flatMap(p => [[fold(p.text), p.text], ...p.children.map(c => [fold(p.text + SEP + c), p.text + SEP + c])]));

    const input = h('input', {
        type: 'text',
        class: 'cat-input',
        autocomplete: 'off',
        spellcheck: 'false',
        role: 'combobox',
        'aria-autocomplete': 'list',
        'aria-expanded': 'false',
        'aria-controls': listId,
    });
    if (id) input.id = id;
    const ghost = h('span', { class: 'cat-ghost', 'aria-hidden': 'true', hidden: true }, '…');
    const menu = h('div', { class: 'cat-menu', id: listId, role: 'listbox', 'aria-label': label || 'Valgmuligheder', hidden: true });
    const msg = h('div', { class: 'pick-msg', role: 'alert' });
    const wrap = h('div', { class: 'cat' }, input, ghost, menu, hidden, msg);
    let msgTimer = 0;
    function showMsg(text) {
        msg.textContent = text;
        clearTimeout(msgTimer);
        if (text) msgTimer = setTimeout(() => (msg.textContent = ''), 5000);
    }

    let items = []; // [{ text, value, parent, final }]
    let active = -1;
    let mixed = false;
    let browsing = false; // åbnet med klik/fokus – der er ikke skrevet noget endnu

    const stored = text => text.replace(/\s*\/\s*$/, '').trim();

    // ---------------------------------------------------------------- Hvad skal listen vise?
    function compute() {
        const text = input.value;
        const m = text.match(/^(.*?)\s*\/\s*(.*)$/);
        const parent = m && byParent.get(fold(m[1].trim()));
        if (browsing && !(parent && !m[2].trim())) {
            // Klik i feltet: alle overkategorier, med den nuværende markeret (image 8)
            const cur = fold(stored(hidden.value).split(SEP)[0] || '');
            const top = parents.map((p, order) => ({ text: p.text, value: p.text, final: !p.children.length, hasChildren: !!p.children.length, order }));
            return { list: top, active: top.findIndex(x => fold(x.text) === cur), view: 'top' };
        }
        if (parent && parent.children.length) {
            // Underkategorierne til den valgte overkategori (image 9)
            const q = m[2].trim();
            const all = parent.children.map((c, order) => ({ text: c, value: parent.text + SEP + c, final: true, order }));
            if (!q) return { list: all, active: all.findIndex(x => x.value === hidden.value), view: 'children' };
            const hits = rank(all, q);
            return { list: hits, active: hits.length ? 0 : -1, view: 'children' };
        }
        const q = text.trim();
        const top = parents.map((p, order) => ({ text: p.text, value: p.text, final: !p.children.length, hasChildren: !!p.children.length, order }));
        if (!q) {
            const cur = fold(stored(hidden.value).split(SEP)[0] || '');
            return { list: top, active: top.findIndex(x => fold(x.text) === cur), view: 'top' };
        }
        // Der er skrevet noget: overkategorier først, derefter underkategorier der matcher.
        const subs = parents.flatMap(p => p.children.map((c, order) => ({ text: p.text + SEP + c, value: p.text + SEP + c, final: true, order: 1000 + order })));
        const hits = [...rank(top, q), ...rank(subs, q).slice(0, 12)];
        return { list: hits, active: hits.length ? 0 : -1, view: 'search' };
    }

    function rank(list, q) {
        return list
            .map(x => ({ ...x, m: fuzzyScore(q, x.text) }))
            .filter(x => x.m && x.m.score > 0)
            .sort((a, b) => b.m.score - a.m.score || a.order - b.order);
    }

    // ---------------------------------------------------------------- Tegning
    function render() {
        const r = compute();
        items = r.list;
        active = r.active;
        menu.dataset.view = r.view;
        if (!items.length) {
            menu.style.removeProperty('--rows');
            menu.replaceChildren(h('div', { class: 'cat-empty' }, 'Ingen match'));
            input.removeAttribute('aria-activedescendant');
            return;
        }
        // To kolonner, der læses oppefra og ned (som image 8 og 9)
        const cols = items.length > 1 ? 2 : 1;
        const rows = Math.ceil(items.length / cols);
        menu.style.setProperty('--rows', String(rows));
        menu.classList.toggle('one-col', cols === 1);
        menu.replaceChildren(
            ...items.map((x, i) =>
                h(
                    'div',
                    {
                        id: `${listId}-${i}`,
                        role: 'option',
                        class: 'cat-item' + (i < rows ? ' col1' : '') + (i === active ? ' active' : ''),
                        'aria-selected': String(i === active),
                        onmousedown: e => e.preventDefault(), // behold fokus i feltet
                        onclick: () => pick(i),
                        onmousemove: () => setActive(i, false),
                    },
                    x.text,
                    x.hasChildren ? h('span', { class: 'cat-slash', 'aria-hidden': 'true' }, ' /') : null,
                ),
            ),
        );
        if (active >= 0) input.setAttribute('aria-activedescendant', `${listId}-${active}`);
        else input.removeAttribute('aria-activedescendant');
    }

    function setActive(i, scroll = true) {
        if (!items.length) return;
        active = (i + items.length) % items.length;
        menu.querySelectorAll('.cat-item').forEach((el, j) => {
            el.classList.toggle('active', j === active);
            el.setAttribute('aria-selected', String(j === active));
        });
        input.setAttribute('aria-activedescendant', `${listId}-${active}`);
        if (scroll) menu.children[active]?.scrollIntoView({ block: 'nearest' });
    }

    // "…" efter "Overkategori / " (image 9)
    let measure = null;
    function updateGhost() {
        const show = document.activeElement === input && /\/\s*$/.test(input.value);
        ghost.hidden = !show;
        if (!show) return;
        measure ||= document.createElement('canvas').getContext('2d');
        const cs = getComputedStyle(input);
        measure.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const w = measure.measureText(input.value.replace(/\s+$/, '') + ' ').width;
        ghost.style.left = `${parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth) + w - input.scrollLeft}px`;
    }

    // ---------------------------------------------------------------- Åbn / luk
    const isOpen = () => !menu.hidden;
    let suspended = false;

    function fieldVisible() {
        const scroller = input.closest('.skema-pane');
        if (!scroller) return true;
        const r = input.getBoundingClientRect();
        const s = scroller.getBoundingClientRect();
        const sticky = scroller.querySelector('.sticky-summary');
        const top = sticky ? sticky.getBoundingClientRect().bottom : s.top;
        return r.bottom > top + 4 && r.top < s.bottom - 4;
    }
    function onScroll(e) {
        if (menu.contains(e.target)) return;
        if (document.activeElement !== input) return close();
        if (isOpen() && !fieldVisible()) {
            menu.hidden = true;
            suspended = true;
        } else if (suspended && fieldVisible()) {
            suspended = false;
            menu.hidden = false;
            place();
        } else if (isOpen()) place();
    }

    function open() {
        if (input.readOnly || input.disabled) return;
        suspended = false;
        render();
        menu.hidden = false;
        wrap.classList.add('open');
        input.setAttribute('aria-expanded', 'true');
        document.addEventListener('scroll', onScroll, true);
        place();
        if (active >= 0) menu.children[active]?.scrollIntoView({ block: 'nearest' });
    }

    function close() {
        suspended = false;
        document.removeEventListener('scroll', onScroll, true);
        menu.hidden = true;
        wrap.classList.remove('open', 'up');
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
    }

    // Åbn opad hvis der ikke er plads under feltet
    function place() {
        wrap.classList.remove('up');
        const scroller = input.closest('.skema-pane, .float-body');
        const bounds = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: innerHeight };
        const r = input.getBoundingClientRect();
        const below = Math.min(bounds.bottom, innerHeight) - r.bottom;
        const above = r.top - Math.max(bounds.top, 0);
        if (below < Math.min(menu.offsetHeight, 260) + 8 && above > below) wrap.classList.add('up');
    }

    // ---------------------------------------------------------------- Værdi
    function commit() {
        const v = stored(input.value);
        if (v === hidden.value) return;
        hidden.value = v;
        hidden.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function pick(i) {
        const x = items[i];
        if (!x) return;
        mixed = false;
        browsing = false;
        showMsg('');
        input.placeholder = placeholder;
        wrap.classList.remove('mixed');
        if (x.final) {
            input.value = x.value; // "Overkategori / Underkategori" (image 10)
            commit();
            close();
            onFinal?.(x.value);
        } else {
            input.value = x.value + SEP; // "Overkategori / …" (image 9) – vælg nu underkategorien
            commit();
            render();
            place();
        }
        updateGhost();
        input.setSelectionRange(input.value.length, input.value.length);
    }

    /** Vis den gemte værdi (bruges også ved fortryd og når et andet skema ændrer den). */
    wrap.render = (isMixed = false) => {
        mixed = isMixed;
        if (document.activeElement !== input || isMixed) input.value = hidden.value;
        input.placeholder = isMixed ? 'forskellig …' : placeholder;
        wrap.classList.toggle('mixed', isMixed);
        updateGhost();
    };

    input.addEventListener('focus', () => {
        browsing = true;
        open();
        updateGhost();
    });
    input.addEventListener('click', () => {
        if (isOpen()) return;
        browsing = true;
        open();
    });
    // Når feltet forlades, gemmes kun en præcis valgmulighed (eller et tomt felt).
    // Fritekst bruges kun til at søge i listen; ellers sættes feltet tilbage.
    function settle() {
        const text = stored(input.value); // "Overkategori / " uden underkategori = overkategorien
        if (!text) {
            if (mixed) return wrap.render(true);
            input.value = '';
            return commit();
        }
        const hit = valid.get(fold(text.replace(/\s*\/\s*/g, SEP)));
        if (hit) {
            input.value = hit;
            mixed = false;
            wrap.classList.remove('mixed');
            return commit();
        }
        showMsg(`“${text}” er ikke en af mulighederne. Vælg en værdi fra listen.`);
        wrap.render(mixed);
    }
    input.addEventListener('blur', () => {
        close();
        settle();
        updateGhost();
    });
    input.addEventListener('input', () => {
        browsing = false;
        showMsg('');
        if (document.activeElement === input) open();
        updateGhost();
    });
    input.addEventListener('scroll', updateGhost);
    input.addEventListener('keydown', e => {
        const rows = Number(menu.style.getPropertyValue('--rows')) || items.length;
        if (e.key === 'Tab' && isOpen() && items.length && !e.altKey && !e.ctrlKey) {
            // Tab / Shift+Tab går rundt i listen
            e.preventDefault();
            setActive(active < 0 ? (e.shiftKey ? items.length - 1 : 0) : active + (e.shiftKey ? -1 : 1));
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!isOpen()) return open();
            setActive(active < 0 ? 0 : active + (e.key === 'ArrowDown' ? 1 : -1));
        } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && isOpen() && active >= 0 && input.selectionStart === input.value.length) {
            const next = active + (e.key === 'ArrowRight' ? rows : -rows);
            if (next >= 0 && next < items.length) {
                e.preventDefault();
                setActive(next);
            }
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (isOpen() && active >= 0) pick(active);
        } else if (e.key === 'Escape') {
            if (isOpen()) {
                e.preventDefault();
                e.stopPropagation();
                close();
            }
        } else if (e.key === 'Backspace' && /\s\/\s*$/.test(input.value) && input.selectionStart === input.value.length) {
            // Tilbage fra underkategorierne til overkategorierne
            e.preventDefault();
            input.value = stored(input.value);
            input.dispatchEvent(new Event('input', { bubbles: true }));
        }
    });

    wrap.render(false);
    return wrap;
}
