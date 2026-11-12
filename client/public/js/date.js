// Datofelt som "Datering" på aarhusarkivet.dk/search: tre små felter – år (4
// cifre), måned og dag – og datoen skal ligge mellem år 1200 og i dag.
// Værdien gemmes som "ÅÅÅÅ", "ÅÅÅÅ-MM" eller "ÅÅÅÅ-MM-DD" i et skjult felt.

import { h } from './util.js';

export const MIN_YEAR = 1200;

// Eksempler som i søgefeltet på aarhusarkivet.dk
const PLACEHOLDERS = { from: ['1600', '01', '01'], to: ['2020', '12', '31'] };

export function parseDate(value) {
    const m = String(value || '').match(/^(\d{1,4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/);
    return m ? [m[1] || '', m[2] || '', m[3] || ''] : [String(value || ''), '', ''];
}

export function composeDate([y, m, d]) {
    if (!y) return '';
    const p = s => s.padStart(2, '0');
    return m ? (d ? `${y}-${p(m)}-${p(d)}` : `${y}-${p(m)}`) : y;
}

/** Fejltekst eller '' hvis datoen er gyldig (tom dato er ikke en fejl her). */
export function validateDate([y, m, d]) {
    if (!y && !m && !d) return '';
    const now = new Date();
    if (!/^\d{4}$/.test(y)) return 'Skriv årstallet med fire cifre.';
    const year = Number(y);
    if (year < MIN_YEAR || year > now.getFullYear()) return `Året skal ligge mellem ${MIN_YEAR} og ${now.getFullYear()}.`;
    if (!m && d) return 'Skriv også en måned.';
    if (m && (Number(m) < 1 || Number(m) > 12)) return 'Måneden skal være mellem 1 og 12.';
    if (d) {
        const days = new Date(year, Number(m), 0).getDate();
        if (Number(d) < 1 || Number(d) > days) return `Dagen skal være mellem 1 og ${days}.`;
    }
    const date = new Date(year, m ? Number(m) - 1 : 0, d ? Number(d) : 1);
    if (date > now) return 'Datoen må ikke ligge i fremtiden.';
    return '';
}

/**
 * hidden: skjult <input>, som bærer den samlede værdi (og 'input'-events).
 * kind: 'from' (startdato) eller 'to' (slutdato). id sættes på årsfeltet.
 */
export function dateField(hidden, { kind = 'from', id, mixed = false, required = false } = {}) {
    const ph = PLACEHOLDERS[kind];
    const mk = (cls, max, label, i) =>
        h('input', {
            type: 'text',
            inputmode: 'numeric',
            class: `date-part ${cls}`,
            maxlength: String(max),
            placeholder: ph[i],
            'aria-label': label,
            autocomplete: 'off',
            spellcheck: 'false',
        });
    const year = mk('date-year', 4, 'År', 0);
    const month = mk('date-month', 2, 'Måned', 1);
    const day = mk('date-day', 2, 'Dag', 2);
    if (id) year.id = id;
    if (required) year.setAttribute('aria-required', 'true');
    const parts = [year, month, day];
    const msg = h('div', { class: 'date-msg', role: 'alert' });
    const row = h('div', { class: 'date-row' }, year, h('span', { class: 'date-sep', 'aria-hidden': 'true' }, '-'), month, h('span', { class: 'date-sep', 'aria-hidden': 'true' }, '-'), day);
    // Samme hjælpetekst som på aarhusarkivet.dk
    const box = h('div', { class: 'date-form', title: `Datoen skal være mellem ${MIN_YEAR} og den aktuelle dato.` }, row, hidden, msg);

    function validate() {
        const err = validateDate(parts.map(p => p.value));
        box.classList.toggle('invalid', !!err);
        msg.textContent = err;
        parts.forEach(p => p.setAttribute('aria-invalid', String(!!err)));
    }

    box.dateRender = (isMixed = false) => {
        const vals = parseDate(hidden.value);
        parts.forEach((p, i) => {
            p.value = vals[i];
            p.placeholder = isMixed ? (i === 0 ? 'forskellig' : '') : ph[i];
        });
        box.classList.toggle('mixed', isMixed);
        validate();
    };

    parts.forEach((p, i) => {
        p.addEventListener('input', () => {
            p.value = p.value.replace(/\D/g, '');
            if (box.classList.contains('mixed')) {
                box.classList.remove('mixed');
                parts.forEach((q, j) => (q.placeholder = ph[j]));
            }
            hidden.value = composeDate(parts.map(q => q.value));
            validate();
            hidden.dispatchEvent(new Event('input', { bubbles: true }));
            // Hop videre når feltet er fyldt ud
            if (p.value.length === Number(p.maxLength) && parts[i + 1] && document.activeElement === p) parts[i + 1].focus();
        });
        p.addEventListener('keydown', e => {
            if (e.key === 'Backspace' && !p.value && parts[i - 1]) {
                e.preventDefault();
                parts[i - 1].focus();
            } else if ((e.key === '-' || e.key === '/' || e.key === '.') && parts[i + 1]) {
                e.preventDefault();
                parts[i + 1].focus();
            }
        });
    });

    box.dateRender(mixed);
    return box;
}
