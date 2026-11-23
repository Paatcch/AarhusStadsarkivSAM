// Datofelt: ét felt hvor man skriver ÅÅÅÅ-MM-DD, jf. SPEC.md.
// Som Datering på aarhusarkivet.dk må datoen ligge mellem år 1200 og i dag, og
// man kan nøjes med år (åååå) eller måned og år (mm-åååå).
//
// Værdien gemmes internt som ÅÅÅÅ, ÅÅÅÅ-MM eller ÅÅÅÅ-MM-DD (så den kan sorteres),
// og vises og skrives sådan (dd-mm-åååå accepteres også, når man skriver).

import { h } from './util.js';

export const MIN_YEAR = 1200;
const pad = n => String(n).padStart(2, '0');

/** "31-12-1965" / "12-1965" / "1965" / "31121965" -> "1965-12-31" / "1965-12" / "1965". '' hvis tom, null hvis ugyldig. */
export function parseDisplayDate(text) {
    const s = String(text ?? '').trim().replace(/[./\s]+/g, '-');
    if (!s) return '';
    let m;
    if ((m = s.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/))) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
    // 8 cifre: ÅÅÅÅMMDD (det nye format) – ellers DDMMÅÅÅÅ
    if ((m = s.match(/^(\d{4})(\d{2})(\d{2})$/)) && Number(m[1]) >= MIN_YEAR && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${m[1]}-${m[2]}-${m[3]}`;
    if ((m = s.match(/^(\d{2})(\d{2})(\d{4})$/))) return `${m[3]}-${m[2]}-${m[1]}`;
    if ((m = s.match(/^(\d{1,2})-(\d{4})$/))) return `${m[2]}-${pad(m[1])}`;
    if ((m = s.match(/^(\d{4})$/))) return m[1];
    if ((m = s.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/))) return m[3] ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : `${m[1]}-${pad(m[2])}`;
    return null;
}

/** Datoer vises som ÅÅÅÅ-MM-DD (SPEC.md) – samme som det gemte format. */
export function formatDisplayDate(iso) {
    return String(iso ?? '');
}

/** Fejltekst for en (intern) dato, eller '' hvis den er gyldig eller tom. */
export function validateDate(iso) {
    if (!iso) return '';
    const m = String(iso).match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
    if (!m) return 'Skriv datoen som ÅÅÅÅ-MM-DD, fx 1965-12-31.';
    const now = new Date();
    const year = Number(m[1]);
    if (year < MIN_YEAR || year > now.getFullYear()) return `Året skal ligge mellem ${MIN_YEAR} og ${now.getFullYear()}.`;
    if (m[2] && (Number(m[2]) < 1 || Number(m[2]) > 12)) return 'Måneden skal være mellem 1 og 12.';
    if (m[3]) {
        const days = new Date(year, Number(m[2]), 0).getDate();
        if (Number(m[3]) < 1 || Number(m[3]) > days) return `Dagen skal være mellem 1 og ${days}.`;
    }
    if (new Date(year, m[2] ? Number(m[2]) - 1 : 0, m[3] ? Number(m[3]) : 1) > now) return 'Datoen må ikke ligge i fremtiden.';
    return '';
}

/** Første og sidste dag en (intern, gyldig) dato dækker: "1965" -> ["1965-01-01", "1965-12-31"]. */
export function dateBounds(iso) {
    const m = String(iso ?? '').match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
    if (!m) return null;
    const y = m[1];
    if (m[3]) return [iso, iso];
    if (m[2]) return [`${y}-${m[2]}-01`, `${y}-${m[2]}-${pad(new Date(Number(y), Number(m[2]), 0).getDate())}`];
    return [`${y}-01-01`, `${y}-12-31`];
}

/** true hvis (den interne) dato ligger efter dags dato – fx "2099" eller "31-12-2030". */
export function isFutureDate(iso) {
    const m = String(iso ?? '').match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
    if (!m) return false;
    const first = new Date(Number(m[1]), m[2] ? Number(m[2]) - 1 : 0, m[3] ? Number(m[3]) : 1);
    return first > new Date();
}

/** true hvis startdatoen ligger efter slutdatoen (begge skal være gyldige). */
export function startAfterEnd(start, end) {
    if (!start || !end || validateDate(start) || validateDate(end)) return false;
    const a = dateBounds(start);
    const b = dateBounds(end);
    return !!a && !!b && a[0] > b[1];
}

/**
 * hidden: skjult <input>, som bærer den interne værdi (og sender 'input'-events).
 * Returnerer feltet. id sættes på tekstfeltet (så labelen peger på det).
 */
export function dateField(hidden, { id, mixed = false, required = false } = {}) {
    const PH = 'ÅÅÅÅ-MM-DD';
    const input = h('input', {
        type: 'text',
        class: 'date-input',
        inputmode: 'numeric',
        autocomplete: 'off',
        spellcheck: 'false',
        placeholder: PH,
        'aria-label': 'Dato (ÅÅÅÅ-MM-DD)',
    });
    if (id) input.id = id;
    if (required) input.setAttribute('aria-required', 'true');
    const msg = h('div', { class: 'date-msg', role: 'alert' });
    const box = h('div', { class: 'date-form', title: `Skriv ÅÅÅÅ-MM-DD. Datoen skal være mellem ${MIN_YEAR} og den aktuelle dato.` }, input, hidden, msg);

    function check(showFormatError) {
        const iso = parseDisplayDate(input.value);
        const err = iso === null ? (showFormatError ? 'Skriv datoen som ÅÅÅÅ-MM-DD, fx 1965-12-31.' : '') : validateDate(iso);
        box.classList.toggle('invalid', !!err);
        input.setAttribute('aria-invalid', String(!!err));
        msg.textContent = err;
        return iso;
    }

    box.dateRender = (isMixed = false) => {
        input.value = formatDisplayDate(hidden.value);
        input.placeholder = isMixed ? 'forskellig …' : PH;
        box.classList.toggle('mixed', isMixed);
        check(true);
    };

    // Fejlhåndtering (SPEC.md): kun tal kan skrives – bogstaver og specialtegn har
    // ingen effekt. Bindestregen er datoens skilletegn (ÅÅÅÅ-MM-DD) og må gerne skrives.
    const ALLOWED = /^[0-9-]*$/;
    input.addEventListener('beforeinput', e => {
        if (!e.inputType.startsWith('insert') || e.data == null) return;
        if (ALLOWED.test(e.data)) return;
        e.preventDefault();
        // Indsat tekst (eller flere tegn på én gang, fx autoudfyld): behold kun tallene
        // ("31.12.1965" -> "31-12-1965"). Et enkelt bogstav har ingen effekt.
        if (e.data.length > 1 || e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop' || e.inputType === 'insertReplacementText') {
            const clean = e.data.replace(/[./\s]+/g, '-').replace(/[^0-9-]/g, '');
            if (clean) {
                input.setRangeText(clean, input.selectionStart, input.selectionEnd, 'end');
                input.dispatchEvent(new Event('input', { bubbles: true }));
            }
        }
    });
    input.addEventListener('paste', e => {
        // Nogle browsere sender ikke data med beforeinput ved indsæt
        const text = e.clipboardData?.getData('text/plain') ?? '';
        if (ALLOWED.test(text)) return;
        e.preventDefault();
        const clean = text.replace(/[./\s]+/g, '-').replace(/[^0-9-]/g, '');
        if (clean) {
            input.setRangeText(clean, input.selectionStart, input.selectionEnd, 'end');
            input.dispatchEvent(new Event('input', { bubbles: true }));
        }
    });

    input.addEventListener('input', () => {
        input.placeholder = PH;
        const iso = check(false);
        // Gyldig dato gemmes i det interne format; ellers gemmes teksten som den er (intet går tabt).
        hidden.value = iso === null ? input.value.trim() : iso;
        hidden.dispatchEvent(new Event('input', { bubbles: true }));
    });
    input.addEventListener('blur', () => {
        const iso = check(true);
        if (iso) input.value = formatDisplayDate(iso); // fx "1965-3-1" -> "1965-03-01"
    });

    box.dateRender(mixed);
    return box;
}
