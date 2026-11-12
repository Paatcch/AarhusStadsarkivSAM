import { getUser } from './api.js';
import { h, initials, onOutsideClick } from './util.js';
import { icons } from './icons.js';
import { renderJobsPage } from './pages/jobs.js';
import { renderSkemaPage } from './pages/skema.js';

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
            h('button', { class: 'settings-btn', type: 'button', title: 'Indstillinger', 'aria-label': 'Indstillinger', html: icons.gear }),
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

    // På smalle skærme samles menupunkterne bag en menuknap.
    const nav = h(
        'nav',
        { class: 'topnav', id: 'topnav', 'aria-label': 'Hovedmenu' },
        h('a', { href: '#/', class: 'topnav-link', onclick: () => closeNav() }, 'Aktuelle jobs'),
        // Sider der ikke findes endnu – vises i menuen, men gør ingenting.
        ['Registeringssedler', 'Meta data', 'Admin panel'].map(label =>
            h('a', { href: '#', class: 'topnav-link', onclick: e => (e.preventDefault(), closeNav()) }, label),
        ),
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

export function askSave() {
    return new Promise(resolve => {
        const done = choice => {
            overlay.remove();
            document.removeEventListener('keydown', onKey);
            resolve(choice);
        };
        const onKey = e => e.key === 'Escape' && done('cancel');
        const overlay = h(
            'div',
            { class: 'modal-overlay' },
            h(
                'div',
                { class: 'modal', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'modal-title' },
                h('h2', { id: 'modal-title' }, 'Vil du gemme registreringen?'),
                h('p', {}, 'Der er ændringer i registreringen, som ikke er gemt. Hvis du lukker uden at gemme, går ændringerne tabt.'),
                h(
                    'div',
                    { class: 'modal-actions' },
                    h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => done('cancel') }, 'Annuller'),
                    h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => done('discard') }, 'Luk uden at gemme'),
                    h('button', { class: 'btn btn-primary', type: 'button', onclick: () => done('save') }, 'Gem'),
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

    const m = hash.match(/^#\/registrering\/([^/]+)(?:\/(\d+))?$/);
    const ctx = { user, navigate };
    document.querySelectorAll('.topnav-link').forEach(a => a.classList.toggle('active', !m && a.getAttribute('href') === '#/'));
    if (m) {
        page.className = 'page page-skema';
        current = renderSkemaPage(page, { ...ctx, regKey: decodeURIComponent(m[1]), jobId: m[2] ? Number(m[2]) : null });
    } else {
        page.className = 'page page-jobs';
        document.title = 'SAM – Aktuelle jobs';
        current = renderJobsPage(page, ctx);
    }
}

window.addEventListener('hashchange', async () => {
    const target = location.hash || '#/';
    if (target === lastHash) return;
    if (current?.isDirty?.()) {
        history.replaceState(null, '', lastHash);
        const choice = await askSave();
        if (choice === 'cancel') return;
        if (choice === 'save') current.save();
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
