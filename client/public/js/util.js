// Små DOM-hjælpere.

const PROPS = new Set(['value', 'checked', 'disabled', 'readOnly', 'rows']);

export function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (PROPS.has(k)) el[k] = v;
        else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat(Infinity)) {
        if (c == null || c === false) continue;
        el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
}

/** ID = første bogstav i hvert navn, fx "Christian Jensen Kallesen" -> "CJK". */
export function initials(name) {
    return name.trim().split(/\s+/).map(w => w[0].toUpperCase()).join('');
}

export function today() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function norm(s) {
    return String(s ?? '').toLocaleLowerCase('da');
}

/** Lukker en popover når der klikkes udenfor. Returnerer en funktion der fjerner lytteren. */
export function onOutsideClick(elements, cb) {
    const handler = e => {
        if (!elements.some(el => el && el.contains(e.target))) cb();
    };
    setTimeout(() => document.addEventListener('mousedown', handler));
    return () => document.removeEventListener('mousedown', handler);
}

export function toast(message) {
    const t = h('div', { class: 'toast', role: 'status' }, message);
    document.body.append(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => {
        t.classList.remove('show');
        setTimeout(() => t.remove(), 250);
    }, 1800);
}
