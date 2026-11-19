// Dansk stavekontrol.
//
// Ordbogen er Stavekontrolden (da_DK, hunspell-format – se /dict/LICENSE-da_DK.txt).
// Her er en lille hunspell-kompatibel tjekker: opslag, præ-/suffikser og danske
// sammensatte ord (via COMPOUNDBEGIN/MIDDLE/END-flagene i ordbogen).
//
// Felter tilknyttes med spellField(textarea). Ord der er stavet forkert, får en
// rød bølgelinje (tegnet i et "spejl" bag tekstfeltet), og et venstreklik på
// ordet viser forslag samt "Ignorer" og "Tilføj til ordbog".

import { h } from './util.js';

// ---------------------------------------------------------------- Ordbog

const DICT_URL = '/dict/da_DK';

let loading = null;
let speller = null;
const live = new Set(); // tilknyttede felter

// "Ignorer" gælder kun for den aktuelle registrering og den aktuelle bruger,
// og huskes i browseren.
let ignored = new Set();
let ignoreKey = null;

/** Kaldes når en registrering åbnes, så de ignorerede ord for den indlæses. */
export function setSpellContext({ userId, regKey }) {
    ignoreKey = `stads-prototype:ignorerede-ord:${userId}:${regKey}`;
    try {
        ignored = new Set(JSON.parse(localStorage.getItem(ignoreKey)) || []);
    } catch {
        ignored = new Set();
    }
}

function ignoreWord(word) {
    ignored.add(word.toLocaleLowerCase('da'));
    if (!ignoreKey) return;
    try {
        localStorage.setItem(ignoreKey, JSON.stringify([...ignored]));
    } catch {
        /* ignorer */
    }
}

export function loadSpeller() {
    if (!loading) {
        loading = Promise.all([fetch(`${DICT_URL}.aff`), fetch(`${DICT_URL}.dic`)])
            .then(rs => {
                if (!rs.every(r => r.ok)) throw new Error('Ordbogen kunne ikke hentes');
                return Promise.all(rs.map(r => r.text()));
            })
            .then(([aff, dic]) => {
                speller = new Speller(aff, dic);
                refreshAll();
                return speller;
            })
            .catch(err => {
                console.warn('Stavekontrol er ikke tilgængelig:', err);
                loading = null;
                return null;
            });
    }
    return loading;
}

const flagList = s => (s ? s.split(',').map(Number) : []);

class Speller {
    constructor(affText, dicText) {
        this.sfx = new Map(); // tilføjet endelse -> regler
        this.pfx = new Map(); // tilføjet forstavelse -> regler
        this.maxSfx = 0;
        this.maxPfx = 0;
        this.rep = [];
        this.try = '';
        this.flags = { forbidden: 6, needAffix: 8, begin: 32, middle: 33, end: 34, onlyInCompound: 36, noSuggest: 86 };
        this.compoundMin = 2;
        this.compoundMax = 10;
        this.parseAff(affText);
        this.parseDic(dicText);
        this.cache = new Map();
        this.formCache = new Map();
    }

    parseAff(text) {
        const named = { FORBIDDENWORD: 'forbidden', NEEDAFFIX: 'needAffix', COMPOUNDBEGIN: 'begin', COMPOUNDMIDDLE: 'middle', COMPOUNDEND: 'end', ONLYINCOMPOUND: 'onlyInCompound', NOSUGGEST: 'noSuggest' };
        for (const raw of text.split(/\r?\n/)) {
            const line = raw.replace(/\s+#.*$/, '');
            if (!line || line[0] === '#') continue;
            const p = line.split(/\s+/);
            const kind = p[0];
            if (named[kind]) this.flags[named[kind]] = Number(p[1]);
            else if (kind === 'COMPOUNDMIN') this.compoundMin = Number(p[1]);
            else if (kind === 'COMPOUNDWORDMAX') this.compoundMax = Number(p[1]);
            else if (kind === 'TRY') this.try = p[1] || '';
            else if (kind === 'REP' && p.length >= 3) this.rep.push([p[1], p[2]]);
            else if ((kind === 'SFX' || kind === 'PFX') && p.length >= 5) {
                const [addRaw, contRaw] = p[3].split('/');
                const rule = {
                    flag: Number(p[1]),
                    strip: p[2] === '0' ? '' : p[2],
                    add: addRaw === '0' ? '' : addRaw,
                    cont: flagList(contRaw),
                    cond: null,
                };
                const cond = p[4];
                if (cond !== '.') rule.cond = new RegExp(kind === 'SFX' ? `(?:${cond})$` : `^(?:${cond})`, 'u');
                const map = kind === 'SFX' ? this.sfx : this.pfx;
                if (!map.has(rule.add)) map.set(rule.add, []);
                map.get(rule.add).push(rule);
                if (kind === 'SFX') this.maxSfx = Math.max(this.maxSfx, rule.add.length);
                else this.maxPfx = Math.max(this.maxPfx, rule.add.length);
            }
        }
    }

    parseDic(text) {
        this.words = new Map();
        const lines = text.split('\n');
        for (let i = 1; i < lines.length; i++) {
            let line = lines[i];
            if (!line) continue;
            // Morfologiske felter ("st:…", "al:…") skæres fra.
            const m = line.match(/\s[a-z]{2}:/);
            if (m) line = line.slice(0, m.index);
            line = line.trimEnd();
            const slash = line.indexOf('/');
            const word = slash >= 0 ? line.slice(0, slash) : line;
            const flags = slash >= 0 ? flagList(line.slice(slash + 1)) : [];
            if (!word) continue;
            const list = this.words.get(word);
            if (list) list.push(flags);
            else this.words.set(word, [flags]);
        }
    }

    /** Alle måder ordet kan dannes på uden sammensætning: [{ flags, standalone }]. */
    forms(w) {
        let res = this.formCache.get(w);
        if (res) return res;
        res = [];
        const F = this.flags;
        const add = (flags, standalone) => res.push({ flags, standalone });

        for (const f of this.words.get(w) || []) {
            add(f, !f.includes(F.needAffix) && !f.includes(F.onlyInCompound) && !f.includes(F.forbidden));
        }
        this.suffixForms(w, null, add);

        for (let k = 0; k <= Math.min(this.maxPfx, w.length - 1); k++) {
            const rules = this.pfx.get(w.slice(0, k));
            if (!rules) continue;
            for (const r of rules) {
                const stem = r.strip + w.slice(k);
                if (r.cond && !r.cond.test(stem)) continue;
                for (const f of this.words.get(stem) || []) {
                    if (!f.includes(r.flag) || f.includes(F.forbidden)) continue;
                    add([...f, ...r.cont], !r.cont.includes(F.onlyInCompound) && !f.includes(F.onlyInCompound));
                }
                this.suffixForms(stem, r, add);
            }
        }
        if (this.formCache.size > 40000) this.formCache.clear();
        this.formCache.set(w, res);
        return res;
    }

    /** Kalder fn(rule, stem) for hver suffiksregel der kan have dannet w. */
    eachSuffix(w, fn) {
        for (let k = 0; k <= Math.min(this.maxSfx, w.length - 1); k++) {
            const rules = this.sfx.get(k ? w.slice(-k) : '');
            if (!rules) continue;
            const base = w.slice(0, w.length - k);
            for (const r of rules) {
                const stem = base + r.strip;
                if (!r.cond || r.cond.test(stem)) fn(r, stem);
            }
        }
    }

    suffixForms(w, prefix, add) {
        const F = this.flags;
        const prefixOk = (f, cont) => !prefix || f.includes(prefix.flag) || cont.includes(prefix.flag);
        const emit = (f, outer, inner) => {
            const cont = [...outer.cont, ...(prefix ? prefix.cont : [])];
            const standalone = !cont.includes(F.onlyInCompound) && !cont.includes(F.needAffix) && !f.includes(F.onlyInCompound);
            add([...f, ...cont], standalone && (!inner || !inner.cont.includes(F.onlyInCompound)));
        };
        this.eachSuffix(w, (r, stem) => {
            // Ét suffiks: stamme + endelse
            for (const f of this.words.get(stem) || []) {
                if (!f.includes(r.flag) || f.includes(F.forbidden) || !prefixOk(f, r.cont)) continue;
                emit(f, r);
            }
            // To suffikser: stamme + indre endelse (der tillader den ydre) + ydre endelse
            this.eachSuffix(stem, (inner, root) => {
                if (!inner.cont.includes(r.flag)) return;
                for (const f of this.words.get(root) || []) {
                    if (!f.includes(inner.flag) || f.includes(F.forbidden) || !prefixOk(f, [...inner.cont, ...r.cont])) continue;
                    emit(f, r, inner);
                }
            });
        });
    }

    isForbidden(w) {
        return (this.words.get(w) || []).some(f => f.includes(this.flags.forbidden));
    }

    simple(w) {
        if (this.isForbidden(w)) return false;
        return this.forms(w).some(x => x.standalone);
    }

    canBe(w, flag) {
        return w.length >= this.compoundMin && this.forms(w).some(x => x.flags.includes(flag));
    }

    compound(w, from = 0, count = 0) {
        const F = this.flags;
        const min = this.compoundMin;
        for (let j = from + min; j <= w.length - min; j++) {
            const part = w.slice(from, j);
            if (!this.canBe(part, count === 0 ? F.begin : F.middle)) continue;
            if (this.canBe(w.slice(j), F.end) && !this.isForbidden(w.slice(j))) return true;
            if (count + 2 < this.compoundMax && this.compound(w, j, count + 1)) return true;
        }
        return false;
    }

    valid(w) {
        return this.simple(w) || (!this.isForbidden(w) && this.compound(w));
    }

    check(word) {
        let ok = this.cache.get(word);
        if (ok !== undefined) return ok;
        ok = this.checkCase(word);
        // Ord med bindestreg: godkend hvis hver del er korrekt.
        if (!ok && word.includes('-')) ok = word.split('-').every(p => !p || this.checkCase(p));
        if (this.cache.size > 20000) this.cache.clear();
        this.cache.set(word, ok);
        return ok;
    }

    checkCase(w) {
        if (this.valid(w)) return true;
        const lower = w.toLocaleLowerCase('da');
        if (lower === w) return false;
        if (this.valid(lower)) return true;
        const cap = lower[0].toLocaleUpperCase('da') + lower.slice(1);
        return cap !== w && this.valid(cap);
    }

    /** Op til `max` rettelsesforslag. */
    suggest(word, max = 5) {
        const lower = word.toLocaleLowerCase('da');
        const isCap = word !== lower && word[0] !== lower[0] && word.slice(1) === lower.slice(1);
        const isUpper = word.length > 1 && word === word.toLocaleUpperCase('da');
        const out = [];
        const seen = new Set([lower]);
        const okSimple = c => this.simple(c) && !this.noSuggest(c);
        const push = c => {
            const key = c.toLocaleLowerCase('da');
            if (seen.has(key)) return;
            seen.add(key);
            out.push(c);
        };

        // 1. Erstatningslisten (REP) fra ordbogen.
        for (const [from, to] of this.rep) {
            const anchoredStart = from.startsWith('^');
            const anchoredEnd = from.endsWith('$');
            const pat = from.replace(/^\^|\$$/g, '');
            const rep = to.replace(/_/g, ' ');
            let idx = lower.indexOf(pat);
            while (idx >= 0) {
                if ((!anchoredStart || idx === 0) && (!anchoredEnd || idx + pat.length === lower.length)) {
                    const cand = lower.slice(0, idx) + rep + lower.slice(idx + pat.length);
                    if (cand.split(' ').every(p => okSimple(p))) push(cand);
                }
                idx = lower.indexOf(pat, idx + 1);
            }
        }

        // 2. Én redigering væk (ombytning, udskiftning, sletning, indsættelse).
        const letters = [...new Set([...this.try.toLocaleLowerCase('da')].filter(c => /\p{L}/u.test(c)))];
        const chars = [...lower];
        const tiers = [[], [], []];
        for (let i = 0; i < chars.length - 1; i++) {
            const c = chars.slice();
            [c[i], c[i + 1]] = [c[i + 1], c[i]];
            tiers[0].push(c.join(''));
        }
        for (let i = 0; i < chars.length; i++) {
            for (const l of letters) {
                if (l === chars[i]) continue;
                const c = chars.slice();
                c[i] = l;
                tiers[1].push(c.join(''));
            }
        }
        for (let i = 0; i < chars.length; i++) tiers[2].push([...chars.slice(0, i), ...chars.slice(i + 1)].join(''));
        for (let i = 0; i <= chars.length; i++) {
            for (const l of letters) tiers[2].push([...chars.slice(0, i), l, ...chars.slice(i)].join(''));
        }
        for (const tier of tiers) {
            for (const c of tier) {
                if (out.length >= max) break;
                if (okSimple(c)) push(c);
            }
        }

        // 3. Ord i ordbogen der ligner (n-gram), hvis der stadig mangler forslag.
        if (out.length < max && lower.length > 2) {
            for (const c of this.similar(lower, max * 3)) {
                if (out.length >= max) break;
                push(c);
            }
        }

        const fix = s => (isUpper ? s.toLocaleUpperCase('da') : isCap ? s[0].toLocaleUpperCase('da') + s.slice(1) : s);
        return out.slice(0, max).map(fix);
    }

    noSuggest(w) {
        const F = this.flags;
        const entries = this.words.get(w);
        return !!entries && entries.every(f => f.includes(F.noSuggest));
    }

    similar(word, limit) {
        const grams = s => {
            const g = new Set();
            for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2));
            return g;
        };
        const target = grams(word);
        const F = this.flags;
        const best = [];
        for (const [w, entries] of this.words) {
            if (Math.abs(w.length - word.length) > 2 || w.includes(' ')) continue;
            if (!entries.some(f => !f.includes(F.noSuggest) && !f.includes(F.forbidden) && !f.includes(F.needAffix) && !f.includes(F.onlyInCompound))) continue;
            const lw = w.toLocaleLowerCase('da');
            let hit = 0;
            for (let i = 0; i < lw.length - 1; i++) if (target.has(lw.slice(i, i + 2))) hit++;
            const score = (2 * hit) / (target.size + Math.max(1, lw.length - 1)) + (lw[0] === word[0] ? 0.1 : 0);
            if (score < 0.5) continue;
            best.push([score, w]);
        }
        best.sort((a, b) => b[0] - a[0]);
        return best
            .slice(0, limit * 3)
            .map(([s, w]) => [s - levenshtein(word, w.toLocaleLowerCase('da')) * 0.15, w])
            .sort((a, b) => b[0] - a[0])
            .slice(0, limit)
            .map(x => x[1]);
    }
}

function levenshtein(a, b) {
    const m = a.length;
    const n = b.length;
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
        const cur = [i];
        for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = cur;
    }
    return prev[n];
}

// ---------------------------------------------------------------- Tekst -> ord

const WORD_RE = /\p{L}[\p{L}\p{M}]*(?:['’-]\p{L}[\p{L}\p{M}]*)*/gu;

/** Ord i teksten der er stavet forkert: [{ start, end, word }]. */
export function misspelled(text) {
    if (!speller || !text) return [];
    const out = [];
    for (const m of text.matchAll(WORD_RE)) {
        const word = m[0];
        const start = m.index;
        const end = start + word.length;
        if ([...word].length < 2) continue;
        // Spring ord med tal over (fx "12a") og forkortelser i versaler (fx "SAM").
        if (/\d/.test(text[start - 1] || '') || /\d/.test(text[end] || '')) continue;
        if (word.length <= 5 && word === word.toLocaleUpperCase('da')) continue;
        if (ignored.has(word.toLocaleLowerCase('da'))) continue;
        if (speller.check(word)) continue;
        // Forkortelse med punktum, fx "f.eks." eller "ca."
        if (text[end] === '.' && speller.check(word + '.')) continue;
        if (text[end] === '.' && /^\p{L}\.\p{L}/u.test(text.slice(end - 1, end + 2))) continue;
        out.push({ start, end, word });
    }
    return out;
}

export function isReady() {
    return !!speller;
}

function refreshAll() {
    for (const f of live) {
        if (!f.textarea.isConnected) live.delete(f);
        else f.render();
    }
}

// ---------------------------------------------------------------- Felter

/**
 * Lægger stavekontrol på et tekstfelt. Returnerer det element der skal
 * indsættes i stedet for tekstfeltet (feltet ligger inde i det).
 */
export function spellField(textarea) {
    textarea.spellcheck = false; // browserens egen stavekontrol slås fra
    const mirror = h('div', { class: 'spell-mirror', 'aria-hidden': 'true' });
    const box = h('div', { class: 'spell-box' }, textarea, mirror);
    const field = {
        textarea,
        errors: [],
        render() {
            // Et ord kontrolleres først når det er skrevet færdigt (man har trykket
            // mellemrum eller forladt ordet) – ikke mens man er i gang med at skrive det.
            const typing = this.typing && document.activeElement === textarea && textarea.selectionStart === textarea.selectionEnd ? textarea.selectionStart : -1;
            this.errors = misspelled(textarea.value).filter(e => e.end !== typing);
            const value = textarea.value;
            const parts = [];
            let pos = 0;
            for (const e of this.errors) {
                if (e.start > pos) parts.push(value.slice(pos, e.start));
                parts.push(h('span', { class: 'spell-err', 'data-start': e.start }, value.slice(e.start, e.end)));
                pos = e.end;
            }
            parts.push(value.slice(pos) + '​');
            mirror.replaceChildren(...parts);
        },
    };
    live.add(field);
    textarea.addEventListener('input', e => {
        closeMenu();
        // Kun når brugeren selv skriver, venter vi med at kontrollere det aktuelle ord.
        field.typing = e.isTrusted !== false && e.inputType !== undefined && e.inputType.startsWith('insert') && !e.inputType.includes('Paste');
        field.render();
    });
    // Når markøren forlader ordet (felt forladt, klik eller piletaster), kontrolleres det også.
    const stopTyping = () => {
        if (!field.typing) return;
        field.typing = false;
        field.render();
    };
    textarea.addEventListener('blur', stopTyping);
    textarea.addEventListener('keyup', e => {
        if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End' || e.key === 'Enter') stopTyping();
    });
    textarea.addEventListener('mousedown', stopTyping);
    textarea.addEventListener('click', e => {
        if (e.button !== 0 || textarea.readOnly) return;
        const s = textarea.selectionStart;
        if (s !== textarea.selectionEnd) return;
        const err = field.errors.find(x => s >= x.start && s <= x.end);
        if (!err) return closeMenu();
        const span = mirror.querySelector(`.spell-err[data-start="${err.start}"]`);
        openMenu(field, err, span || textarea);
    });
    textarea.addEventListener('keydown', e => {
        if (menu && e.key === 'Escape') {
            e.stopPropagation();
            closeMenu();
        }
    });
    field.render();
    loadSpeller();
    box.spellRender = () => field.render(); // bruges når værdien sættes udefra
    return box;
}

// ---------------------------------------------------------------- Forslagsmenu

let menu = null;
let menuCleanup = null;

function closeMenu() {
    if (!menu) return;
    menu.remove();
    menu = null;
    menuCleanup?.();
    menuCleanup = null;
}

function openMenu(field, err, anchor) {
    closeMenu();
    const { textarea } = field;
    const suggestions = speller ? speller.suggest(err.word) : [];

    const replace = text => {
        closeMenu();
        textarea.focus();
        textarea.setRangeText(text, err.start, err.end, 'end');
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
    };

    menu = h(
        'div',
        { class: 'spell-menu', role: 'menu', 'aria-label': `Stavekontrol: ${err.word}` },
        suggestions.length
            ? suggestions.map(s => h('button', { type: 'button', role: 'menuitem', class: 'spell-sugg', onclick: () => replace(s) }, s))
            : h('div', { class: 'spell-none' }, 'Ingen forslag'),
        h('div', { class: 'spell-sep', role: 'separator' }),
        h(
            'div',
            { class: 'spell-actions' },
            h(
                'button',
                {
                    type: 'button',
                    role: 'menuitem',
                    class: 'spell-action',
                    onclick: () => {
                        ignoreWord(err.word);
                        closeMenu();
                        refreshAll();
                        textarea.focus();
                    },
                },
                'Ignorer',
            ),
            // Personlig ordbog (gælder alle registreringer for brugeren) har endnu ingen funktion, jf. SPEC.md.
            h('button', { type: 'button', role: 'menuitem', class: 'spell-action' }, 'Tilføj til personlig ordbog'),
        ),
    );
    document.body.append(menu);

    const r = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    let top = r.bottom + 6;
    if (top + mh > innerHeight - 8) top = Math.max(8, r.top - mh - 6);
    const left = Math.min(Math.max(8, r.left), innerWidth - mw - 8);
    menu.style.top = `${top}px`;
    menu.style.left = `${left}px`;

    const items = () => [...menu.querySelectorAll('button')];
    menu.addEventListener('keydown', e => {
        const list = items();
        const i = list.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            list[(i + 1) % list.length].focus();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            list[(i - 1 + list.length) % list.length].focus();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeMenu();
            textarea.focus();
        }
    });

    const onDown = e => {
        if (menu && !menu.contains(e.target) && e.target !== textarea) closeMenu();
    };
    const onScroll = e => {
        if (menu && !menu.contains(e.target)) closeMenu();
    };
    setTimeout(() => document.addEventListener('mousedown', onDown));
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', closeMenu);
    menuCleanup = () => {
        document.removeEventListener('mousedown', onDown);
        document.removeEventListener('scroll', onScroll, true);
        window.removeEventListener('resize', closeMenu);
    };
}

export { closeMenu as closeSpellMenu };
