// Små DOM-hjælpere.

// replaceChildren/append/prepend laver null og false om til teksten "null"/"false".
// Betingede elementer (x ? h(...) : null) må aldrig vises som "null" (SPEC.md) –
// derfor springes null, undefined og false over overalt.
for (const proto of [Element.prototype, DocumentFragment.prototype]) {
    for (const name of ['replaceChildren', 'append', 'prepend']) {
        const orig = proto[name];
        proto[name] = function (...nodes) {
            return orig.apply(this, nodes.filter(n => n != null && n !== false));
        };
    }
}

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
    // Lukkes popoveren før lytteren er sat på (fx Esc lige efter klik), må den ikke sættes på bagefter
    let removed = false;
    const t = setTimeout(() => !removed && document.addEventListener('mousedown', handler));
    return () => {
        removed = true;
        clearTimeout(t);
        document.removeEventListener('mousedown', handler);
    };
}

/**
 * Lille dialog i samme stil som gem-dialogen.
 *   kind: 'alert' (kun OK), 'confirm' (Annuller / OK) eller 'prompt' (tekstfelt)
 *   warning: true viser advarselsikonet (design-images/Icons/warning-icon.svg)
 * Resolver med true/false (alert/confirm) eller teksten / null (prompt).
 */
export function dialog({ kind = 'alert', title, text = '', ok = 'OK', cancel = 'Annuller', warning = false, value = '', label = '', placeholder = '' } = {}) {
    return new Promise(resolve => {
        const prevFocus = document.activeElement;
        const field = kind === 'prompt' ? h('input', { type: 'text', class: 'dialog-input', value, placeholder, 'aria-label': label || title }) : null;
        const err = kind === 'prompt' ? h('div', { class: 'dialog-error', role: 'alert' }) : null;
        const done = result => {
            overlay.remove();
            document.removeEventListener('keydown', onKey, true);
            prevFocus?.focus?.({ preventScroll: true });
            resolve(result);
        };
        const accept = () => {
            if (!field) return done(true);
            const v = field.value.trim();
            if (!v) {
                err.textContent = 'Skriv et navn.';
                field.focus();
                return;
            }
            done(v);
        };
        const onKey = e => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                done(kind === 'prompt' ? null : false);
            } else if (e.key === 'Enter' && (field ? document.activeElement === field : true)) {
                e.preventDefault();
                e.stopPropagation();
                accept();
            }
        };
        const okBtn = h('button', { class: 'btn btn-primary', type: 'button', onclick: accept }, ok);
        const overlay = h(
            'div',
            { class: 'modal-overlay' },
            h(
                'div',
                { class: 'modal' + (warning ? ' modal-warning' : ''), role: kind === 'prompt' ? 'dialog' : 'alertdialog', 'aria-modal': 'true', 'aria-label': title },
                h(
                    'div',
                    { class: 'modal-head' },
                    warning ? h('img', { class: 'modal-icon', src: '/img/icons/warning-icon.svg', alt: 'Advarsel' }) : null,
                    h('h2', {}, title),
                ),
                text ? h('p', {}, text) : null,
                field,
                err,
                h(
                    'div',
                    { class: 'modal-actions' },
                    kind === 'alert' ? null : h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => done(kind === 'prompt' ? null : false) }, cancel),
                    okBtn,
                ),
            ),
        );
        document.body.append(overlay);
        document.addEventListener('keydown', onKey, true);
        if (field) {
            field.focus();
            field.select();
        } else okBtn.focus();
    });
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
