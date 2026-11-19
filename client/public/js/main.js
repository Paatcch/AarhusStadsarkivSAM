import { getUser } from './api.js';
import { h, initials, onOutsideClick } from './util.js';
import { icons } from './icons.js';
import { renderJobsPage } from './pages/jobs.js';
import { renderSkemaPage } from './pages/skema.js';
import { renderSettingsPage } from './pages/settings.js';
import { renderOpretPage, openReopenDialog } from './pages/seddel.js';

const user = await getUser();
user.id = initials(user.name);

const app = document.getElementById('app');
const page = h('main', { class: 'page' });
app.append(topbar(), page);

// ---------------------------------------------------------------- Top-bar

function topbar() {
    const userBtn = h(
        'button',
        { class: 'user-btn', type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false' },
        h('span', { class: 'icon', html: icons.user }),
        user.id,
    );

    const menu = h(
        'div',
        { class: 'user-menu', role: 'dialog', 'aria-label': 'Bruger', hidden: true },
        h('div', { class: 'user-row' }, h('span', { class: 'icon user-menu-icon', html: icons.user }), h('span', {}, user.name)),
        h('div', { class: 'user-row' }, h('span', { class: 'user-row-label' }, 'ID'), h('span', {}, user.id)),
        h(
            'div',
            { class: 'user-actions' },
            h('button', {
                class: 'settings-btn',
                type: 'button',
                title: 'Indstillinger',
                'aria-label': 'Indstillinger',
                html: icons.gear,
                onclick: () => {
                    close();
                    navigate('#/indstillinger');
                },
            }),
            h('button', { class: 'logout-btn', type: 'button' }, 'Log ud', h('span', { class: 'icon', html: icons.logout })),
        ),
    );

    let removeOutside = null;
    const close = () => {
        menu.hidden = true;
        userBtn.classList.remove('open');
        userBtn.setAttribute('aria-expanded', 'false');
        removeOutside?.();
        removeOutside = null;
    };
    userBtn.addEventListener('click', () => {
        if (!menu.hidden) return close();
        menu.hidden = false;
        userBtn.classList.add('open');
        userBtn.setAttribute('aria-expanded', 'true');
        removeOutside = onOutsideClick([menu, userBtn], close);
    });
    document.addEventListener('keydown', e => e.key === 'Escape' && !menu.hidden && close());

    // "Registeringssedler" har en rulleliste med Genåbn / Opret registreringsseddel.
    const seddelMenu = h(
        'div',
        { class: 'topnav-menu', id: 'seddel-menu', role: 'menu', hidden: true },
        h(
            'button',
            {
                type: 'button',
                role: 'menuitem',
                onclick: () => {
                    closeAll();
                    openReopenDialog({ navigate });
                },
            },
            'Genåbn registreringsseddel',
        ),
        h(
            'button',
            {
                type: 'button',
                role: 'menuitem',
                onclick: () => {
                    closeAll();
                    navigate('#/opret-registreringsseddel');
                },
            },
            'Opret registreringsseddel',
        ),
    );
    const seddelBtn = h(
        'button',
        {
            type: 'button',
            class: 'topnav-link topnav-drop',
            'data-route': 'seddel',
            'aria-haspopup': 'true',
            'aria-expanded': 'false',
            'aria-controls': 'seddel-menu',
        },
        'Registeringssedler',
        h('span', { class: 'icon topnav-caret', html: icons.chevronDown }),
    );
    let removeSeddelOutside = null;
    function closeSeddel() {
        seddelMenu.hidden = true;
        seddelBtn.setAttribute('aria-expanded', 'false');
        seddelBtn.classList.remove('open');
        removeSeddelOutside?.();
        removeSeddelOutside = null;
    }
    seddelBtn.addEventListener('click', () => {
        if (!seddelMenu.hidden) return closeSeddel();
        seddelMenu.hidden = false;
        seddelBtn.setAttribute('aria-expanded', 'true');
        seddelBtn.classList.add('open');
        removeSeddelOutside = onOutsideClick([seddelMenu, seddelBtn], closeSeddel);
        seddelMenu.querySelector('button')?.focus();
    });
    seddelMenu.addEventListener('keydown', e => {
        const items = [...seddelMenu.querySelectorAll('button')];
        const i = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') (e.preventDefault(), items[(i + 1) % items.length].focus());
        else if (e.key === 'ArrowUp') (e.preventDefault(), items[(i - 1 + items.length) % items.length].focus());
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !seddelMenu.hidden) {
            closeSeddel();
            seddelBtn.focus();
        }
    });

    // På smalle skærme samles menupunkterne bag en menuknap.
    const nav = h(
        'nav',
        { class: 'topnav', id: 'topnav', 'aria-label': 'Hovedmenu' },
        h('a', { href: '#/', class: 'topnav-link', 'data-route': 'jobs', onclick: () => closeAll() }, 'Aktuelle jobs'),
        h('div', { class: 'topnav-item' }, seddelBtn, seddelMenu),
    );
    const navBtn = h('button', {
        type: 'button',
        class: 'topnav-toggle',
        'aria-label': 'Menu',
        'aria-controls': 'topnav',
        'aria-expanded': 'false',
        html: icons.menu,
    });
    let removeNavOutside = null;
    function closeNav() {
        nav.classList.remove('open');
        navBtn.setAttribute('aria-expanded', 'false');
        removeNavOutside?.();
        removeNavOutside = null;
    }
    function closeAll() {
        closeSeddel();
        closeNav();
    }
    navBtn.addEventListener('click', () => {
        if (nav.classList.contains('open')) return closeNav();
        nav.classList.add('open');
        navBtn.setAttribute('aria-expanded', 'true');
        removeNavOutside = onOutsideClick([nav, navBtn], closeNav);
    });
    document.addEventListener('keydown', e => e.key === 'Escape' && nav.classList.contains('open') && closeNav());

    return h(
        'header',
        { class: 'topbar' },
        h('div', { class: 'topbar-left' }, navBtn, nav),
        h(
            'div',
            { class: 'topbar-right' },
            h('div', { class: 'user-wrap' }, userBtn),
            menu,
            h(
                'div',
                { class: 'window-controls', 'aria-hidden': 'true' },
                h('span', { html: icons.minimize }),
                h('span', { html: icons.maximize }),
                h('span', { html: icons.close }),
            ),
        ),
    );
}

// ---------------------------------------------------------------- Gem-dialog

/**
 * Spørger om ændringerne skal gemmes. `details` (valgfri) er en liste over
 * ændringer: [{ title, changes: [{ label, before, after }] }], som vises med
 * knappen "Se detaljer".
 */
export function askSave({ title = null, text, details = null } = {}) {
    return new Promise(resolve => {
        const done = choice => {
            overlay.remove();
            document.removeEventListener('keydown', onKey);
            resolve(choice);
        };
        const onKey = e => e.key === 'Escape' && done('cancel');
        const show = v => (v === '' || v == null ? h('em', { class: 'diff-empty' }, '(tom)') : String(v));
        const detailBox = details?.length
            ? h(
                  'div',
                  { class: 'save-details', id: 'save-details', hidden: true },
                  details.map(d =>
                      h(
                          'section',
                          { class: 'diff-job' },
                          h('h3', {}, d.title),
                          d.changes.length
                              ? h(
                                    'table',
                                    { class: 'diff-table' },
                                    h('thead', {}, h('tr', {}, h('th', {}, 'Felt'), h('th', {}, 'Før'), h('th', {}, 'Efter'))),
                                    h(
                                        'tbody',
                                        {},
                                        d.changes.map(c => h('tr', {}, h('th', { scope: 'row' }, c.label), h('td', { class: 'diff-before' }, show(c.before)), h('td', { class: 'diff-after' }, show(c.after)))),
                                    ),
                                )
                              : null,
                          d.note ? h('p', { class: 'diff-note' }, d.note) : null,
                      ),
                  ),
              )
            : null;
        // Understreget "se detaljer" lige efter teksten
        const detailsBtn = detailBox
            ? h(
                  'button',
                  {
                      class: 'link-btn details-btn',
                      type: 'button',
                      'aria-expanded': 'false',
                      'aria-controls': 'save-details',
                      onclick: () => {
                          detailBox.hidden = !detailBox.hidden;
                          detailsBtn.textContent = detailBox.hidden ? 'se detaljer' : 'skjul detaljer';
                          detailsBtn.setAttribute('aria-expanded', String(!detailBox.hidden));
                          overlay.querySelector('.modal').classList.toggle('wide', !detailBox.hidden);
                      },
                  },
                  'se detaljer',
              )
            : null;
        // Tre knapper: "Luk uden at gemme" og "Annuller" er hvide, "Gem" er mørkeblå
        const overlay = h(
            'div',
            { class: 'modal-overlay' },
            h(
                'div',
                { class: 'modal save-modal', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': title ? 'modal-title' : null, 'aria-describedby': 'modal-text', 'aria-label': title ? null : 'Ikke gemte ændringer' },
                title ? h('h2', { id: 'modal-title' }, title) : null,
                h('p', { id: 'modal-text', class: 'save-text' }, text || 'Ikke gemte ændringer i registreringen. Hvis du lukker uden at gemme, går ændringerne tabt.', detailsBtn ? ' ' : null, detailsBtn),
                detailBox,
                h(
                    'div',
                    { class: 'modal-actions' },
                    h('button', { class: 'btn btn-ghost btn-white save-discard', type: 'button', onclick: () => done('discard') }, 'Luk uden at gemme'),
                    h('button', { class: 'btn btn-ghost btn-white save-cancel', type: 'button', onclick: () => done('cancel') }, 'Annuller'),
                    h('button', { class: 'btn btn-primary save-ok', type: 'button', onclick: () => done('save') }, 'Gem'),
                ),
            ),
        );
        document.body.append(overlay);
        document.addEventListener('keydown', onKey);
        overlay.querySelector('.btn-primary').focus();
    });
}

// ---------------------------------------------------------------- Routing

let current = null;
let lastHash = null;

function navigate(hash) {
    if (location.hash === hash) return;
    location.hash = hash;
}

function render(hash) {
    lastHash = hash;
    current?.destroy?.();
    current = null;
    page.replaceChildren();

    const m = hash.match(/^#\/registrering\/([^/?]+)(?:\/(\d+))?$/);
    const ctx = { user, navigate };
    let route = 'jobs';
    if (m) {
        route = 'skema';
        page.className = 'page page-skema';
        current = renderSkemaPage(page, { ...ctx, regKey: decodeURIComponent(m[1]), jobId: m[2] ? Number(m[2]) : null });
    } else if (hash === '#/indstillinger') {
        route = 'settings';
        page.className = 'page page-jobs';
        current = renderSettingsPage(page, ctx);
    } else if (hash === '#/opret-registreringsseddel') {
        route = 'seddel';
        page.className = 'page page-jobs';
        current = renderOpretPage(page, ctx);
    } else {
        page.className = 'page page-jobs';
        document.title = 'SAM – Aktuelle jobs';
        current = renderJobsPage(page, ctx);
    }
    document.querySelectorAll('.topnav-link').forEach(a => a.classList.toggle('active', a.dataset.route === route));
}

window.addEventListener('hashchange', async () => {
    const target = location.hash || '#/';
    if (target === lastHash) return;
    if (current?.isDirty?.()) {
        history.replaceState(null, '', lastHash);
        const choice = await askSave({ ...(current.dialog || {}), details: current.getChanges?.() || null });
        if (choice === 'cancel') return;
        if (choice === 'save') {
            current.save();
            if (current?.isDirty?.()) return; // fx en registreringsseddel med manglende felter
        }
        history.pushState(null, '', target);
    }
    render(target);
});

window.addEventListener('beforeunload', e => {
    if (current?.isDirty?.()) {
        e.preventDefault();
        e.returnValue = '';
    }
});

render(location.hash || '#/');
