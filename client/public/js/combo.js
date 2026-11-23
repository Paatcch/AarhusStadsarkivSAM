// Egen rulleliste i stil med VS Code: listen filtreres mens man skriver, og den
// bedste match står øverst og er markeret. Bogstaverne der matcher, fremhæves.
//
//   const el = combobox(input, options)  -> element der indsættes i stedet for input

import { h } from './util.js';
import { icons } from './icons.js';

let uid = 0;

const fold = s => s.toLocaleLowerCase('da');

/**
 * Fuzzy-match som i VS Code: alle bogstaverne i søgningen skal findes i
 * rækkefølge. Sammenhængende bogstaver, starten af ord og starten af teksten
 * giver point. Returnerer null hvis der ikke er match.
 */
export function fuzzyScore(query, text) {
    const q = fold(query);
    const t = fold(text);
    if (!q) return { score: 0, hits: [] };

    const idx = t.indexOf(q);
    if (idx >= 0) {
        const wordStart = idx === 0 || /[\s/(\-–.,]/.test(t[idx - 1]);
        const hits = Array.from({ length: q.length }, (_, i) => idx + i);
        return { score: 1000 + (idx === 0 ? 500 : 0) + (wordStart ? 200 : 0) - idx - t.length * 0.1, hits };
    }

    let score = 0;
    let ti = 0;
    let prev = -2;
    const hits = [];
    for (const ch of q) {
        if (ch === ' ') continue;
        const found = t.indexOf(ch, ti);
        if (found < 0) return null;
        const wordStart = found === 0 || /[\s/(\-–.,]/.test(t[found - 1]);
        score += 10 + (found === prev + 1 ? 15 : 0) + (wordStart ? 20 : 0) - Math.min(found - ti, 10);
        hits.push(found);
        prev = found;
        ti = found + 1;
    }
    return { score: score - t.length * 0.1, hits };
}

/**
 * hidden (valgfri): skjult <input>, som bærer den gemte værdi. Så er feltet
 * "strengt" (Fejlhåndtering i SPEC.md): man kan skrive for at søge i listen,
 * men kun de præcise valgmuligheder kan gemmes. Skrives der noget andet, sættes
 * feltet tilbage til den gemte værdi, når man forlader det.
 */
export function combobox(input, options, { label, hidden = null, placeholder = '', arrow = true } = {}) {
    const id = `combo-${++uid}`;
    const list = h('ul', { class: 'combo-list', id, role: 'listbox', hidden: true, 'aria-label': label || 'Valgmuligheder' });
    const toggle = h('button', {
        type: 'button',
        class: 'combo-toggle',
        tabindex: '-1',
        'aria-label': 'Vis valgmuligheder',
        html: icons.chevronDown,
    });
    const msg = h('div', { class: 'pick-msg', role: 'alert' });
    // Uden "fold ud"-pil: listen åbnes ved at klikke i feltet og lukkes ved at vælge eller klikke udenfor
    const wrap = h('div', { class: 'combo' + (arrow ? '' : ' no-arrow') }, input, arrow ? toggle : null, list, hidden, msg);

    // ---------------------------------------------------------------- Streng værdi
    const exact = text => options.find(o => fold(o) === fold(text.trim()));
    let msgTimer = 0;
    function showMsg(text) {
        msg.textContent = text;
        clearTimeout(msgTimer);
        if (text) msgTimer = setTimeout(() => (msg.textContent = ''), 5000);
    }
    function commit(value) {
        if (!hidden) return;
        input.value = value;
        if (hidden.value === value) return;
        hidden.value = value;
        hidden.dispatchEvent(new Event('input', { bubbles: true }));
    }
    /** Når feltet forlades: kun en præcis valgmulighed (eller tomt) gemmes. */
    function settle() {
        if (!hidden) return;
        const text = input.value.trim();
        const mixed = wrap.classList.contains('mixed');
        if (!text) return mixed ? undefined : commit(''); // "forskellig …" bevares, hvis man ikke har valgt noget
        const hit = exact(text);
        if (hit) {
            wrap.classList.remove('mixed');
            return commit(hit);
        }
        showMsg(`“${text}” er ikke en af mulighederne. Vælg en værdi fra listen.`);
        wrap.render?.(wrap.classList.contains('mixed'));
    }
    if (hidden) {
        wrap.render = (isMixed = false) => {
            input.value = isMixed ? '' : hidden.value;
            input.placeholder = isMixed ? 'forskellig …' : placeholder;
            wrap.classList.toggle('mixed', isMixed);
        };
        wrap.render(false);
    }

    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', id);
    input.autocomplete = 'off';

    let items = [];
    let active = -1;
    let showAll = false;

    function render() {
        const query = showAll ? '' : input.value.trim();
        items = options
            .map((text, order) => ({ text, order, m: fuzzyScore(query, text) }))
            .filter(x => x.m)
            .sort((a, b) => (query ? b.m.score - a.m.score : 0) || a.order - b.order);
        if (!items.length) {
            list.replaceChildren(h('li', { class: 'combo-empty', role: 'presentation' }, 'Ingen match'));
            active = -1;
            return;
        }
        // Står værdien allerede i listen, markeres den; ellers den bedste match.
        const current = items.findIndex(x => x.text === input.value);
        active = current >= 0 ? current : 0;
        list.replaceChildren(
            ...items.map((x, i) =>
                h(
                    'li',
                    {
                        id: `${id}-${i}`,
                        role: 'option',
                        class: 'combo-item' + (i === active ? ' active' : ''),
                        'aria-selected': String(i === active),
                        onmousedown: e => e.preventDefault(), // behold fokus i feltet
                        onclick: () => pick(i),
                        onmousemove: () => setActive(i, false),
                    },
                    highlight(x.text, showAll ? [] : x.m.hits),
                ),
            ),
        );
        input.setAttribute('aria-activedescendant', `${id}-${active}`);
    }

    function highlight(text, hits) {
        if (!hits.length) return text;
        const set = new Set(hits);
        const out = [];
        let buf = '';
        let on = false;
        [...text].forEach((ch, i) => {
            const hit = set.has(i);
            if (hit !== on && buf) {
                out.push(on ? h('span', { class: 'combo-hit' }, buf) : buf);
                buf = '';
            }
            on = hit;
            buf += ch;
        });
        if (buf) out.push(on ? h('span', { class: 'combo-hit' }, buf) : buf);
        return out;
    }

    function setActive(i, scroll = true) {
        if (!items.length) return;
        active = (i + items.length) % items.length;
        list.querySelectorAll('.combo-item').forEach((li, j) => {
            li.classList.toggle('active', j === active);
            li.setAttribute('aria-selected', String(j === active));
        });
        input.setAttribute('aria-activedescendant', `${id}-${active}`);
        if (scroll) list.children[active]?.scrollIntoView({ block: 'nearest' });
    }

    function isOpen() {
        return !list.hidden;
    }

    // Listen skjules, mens feltet er rullet ud af syne, og kommer igen når
    // feltet er synligt – men kun hvis markøren stadig står i feltet.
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
        if (list.contains(e.target)) return;
        if (document.activeElement !== input) return close();
        if (isOpen() && !fieldVisible()) {
            list.hidden = true;
            wrap.classList.remove('open');
            suspended = true;
        } else if (suspended && fieldVisible()) {
            suspended = false;
            list.hidden = false;
            wrap.classList.add('open');
            place();
        } else if (isOpen()) {
            place();
        }
    }

    function open(all = false) {
        if (input.readOnly || input.disabled) return;
        showAll = all;
        suspended = false;
        render();
        list.hidden = false;
        wrap.classList.add('open');
        input.setAttribute('aria-expanded', 'true');
        document.addEventListener('scroll', onScroll, true);
        place();
        list.children[active]?.scrollIntoView({ block: 'nearest' });
    }

    function close() {
        const wasActive = isOpen() || suspended;
        suspended = false;
        document.removeEventListener('scroll', onScroll, true);
        if (!wasActive) return;
        list.hidden = true;
        wrap.classList.remove('open', 'up');
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
    }

    // Åbn opad hvis der ikke er plads under feltet.
    function place() {
        wrap.classList.remove('up');
        const scroller = input.closest('.skema-pane');
        const bounds = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: innerHeight };
        const r = input.getBoundingClientRect();
        const below = Math.min(bounds.bottom, innerHeight) - r.bottom;
        const above = r.top - Math.max(bounds.top, 0);
        if (below < Math.min(list.offsetHeight, 220) + 8 && above > below) wrap.classList.add('up');
    }

    function pick(i) {
        const x = items[i];
        if (!x) return;
        showMsg('');
        if (hidden) {
            wrap.classList.remove('mixed');
            commit(x.text);
            close();
            return;
        }
        input.value = x.text;
        close();
        input.dispatchEvent(new Event('input', { bubbles: true }));
        close();
    }

    input.addEventListener('input', () => {
        showMsg('');
        if (document.activeElement === input) open(false);
    });
    input.addEventListener('click', () => (isOpen() ? null : open(true)));
    input.addEventListener('blur', () => {
        close();
        settle();
    });
    input.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!isOpen()) return open(true);
            setActive(active + (e.key === 'ArrowDown' ? 1 : -1));
        } else if (e.key === 'PageDown' || e.key === 'PageUp') {
            if (!isOpen()) return;
            e.preventDefault();
            setActive(Math.max(0, Math.min(items.length - 1, active + (e.key === 'PageDown' ? 8 : -8))));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (isOpen() && active >= 0) pick(active);
        } else if (e.key === 'Escape') {
            if (isOpen()) {
                e.preventDefault();
                e.stopPropagation();
                close();
            }
        } else if (e.key === 'Tab') {
            close();
        }
    });
    toggle.addEventListener('mousedown', e => e.preventDefault());
    toggle.addEventListener('click', () => {
        if (isOpen()) return close();
        input.focus();
        open(true);
    });

    return wrap;
}
