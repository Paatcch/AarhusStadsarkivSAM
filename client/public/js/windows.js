// Vindue-baseret gui: små vinduer inde på siden, som kan flyttes (træk i
// titellinjen) og ændres i størrelse (træk i alle hjørner og kanter). Det vindue
// man trykker på, kommer forrest og får en mørkeblå kant. Bliver browservinduet
// mindre, justeres vinduerne, så man stadig kan se og flytte på dem alle.
//
//   const wm = createWindowing(canvas, { onActivate })
//   const win = wm.add(content, { title, rect: {x,y,w,h}, closable, onClose, kind })
//   win.setTitle(t) · win.remove() · win.rect() · win.setRect(r) · wm.activate(win)

import { h } from './util.js';
import { icons } from './icons.js';

const MIN_W = 240;
const MIN_H = 140;
const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

export function createWindowing(canvas, { onActivate = () => {} } = {}) {
    const wins = [];
    let z = 10;
    let activeWin = null;

    // Hele vinduet holdes inden for siden (mindre end siden, hvis der ikke er plads)
    function clampRect(r) {
        const cw = canvas.clientWidth;
        const ch = canvas.clientHeight;
        const w = Math.min(cw, Math.max(Math.min(MIN_W, cw), r.w));
        const hh = Math.min(ch, Math.max(Math.min(MIN_H, ch), r.h));
        const x = Math.max(0, Math.min(r.x, cw - w));
        const y = Math.max(0, Math.min(r.y, ch - hh));
        return { x, y, w, h: hh };
    }

    function activate(win) {
        if (!win) return;
        win.el.style.zIndex = String(++z);
        if (activeWin === win) return;
        activeWin = win;
        wins.forEach(w => w.el.classList.toggle('active', w === win));
        onActivate(win);
    }

    function add(content, { title = '', rect, closable = false, onClose = null, kind = '', closeLabel = 'Luk dette skema' } = {}) {
        const titleEl = h('span', { class: 'float-title' }, title);
        const closeBtn = closable
            ? h('button', {
                  type: 'button',
                  class: 'pane-close float-close',
                  title: closeLabel,
                  'aria-label': closeLabel,
                  html: icons.close,
                  onpointerdown: e => e.stopPropagation(),
                  onclick: e => {
                      e.stopPropagation();
                      onClose?.(win);
                  },
              })
            : null;
        const bar = h('div', { class: 'float-bar', title: 'Træk for at flytte vinduet' }, titleEl, closeBtn);
        const body = h('div', { class: 'float-body' }, content);
        const grips = EDGES.map(edge => h('div', { class: `float-resize float-resize-${edge}`, 'data-edge': edge, 'aria-hidden': 'true' }));
        const el = h('section', { class: `float-win ${kind ? `float-${kind}` : ''}`, role: 'dialog', 'aria-label': title }, bar, body, ...grips);
        let want = null; // den størrelse/placering brugeren har valgt
        const win = {
            el,
            body,
            bar,
            kind,
            content,
            setTitle: t => {
                titleEl.textContent = t;
                el.setAttribute('aria-label', t);
            },
            rect: () => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }),
            setRect: (r, { remember = true } = {}) => {
                if (remember) want = { ...r };
                const c = clampRect(r);
                Object.assign(el.style, { left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.h}px` });
            },
            refit: () => want && win.setRect(want, { remember: false }),
            remove: () => {
                el.remove();
                const i = wins.indexOf(win);
                if (i >= 0) wins.splice(i, 1);
                if (activeWin === win) activeWin = null;
            },
        };
        canvas.append(el);
        win.setRect(rect || { x: 24 + wins.length * 28, y: 24 + wins.length * 28, w: 480, h: 420 });
        el.addEventListener('pointerdown', () => activate(win), true);
        el.addEventListener('focusin', () => activate(win));

        // Flyt: træk i titellinjen
        drag(bar, () => {
            const start = win.rect();
            return (dx, dy) => win.setRect({ ...start, x: start.x + dx, y: start.y + dy });
        }, 'moving-win');
        // Størrelse: træk i alle hjørner og kanter
        for (const g of grips) {
            const edge = g.dataset.edge;
            drag(g, () => {
                const s = win.rect();
                const cw = canvas.clientWidth;
                const ch = canvas.clientHeight;
                return (dx, dy) => {
                    let { x, y, w, h: hh } = s;
                    if (edge.includes('e')) w = Math.min(cw - s.x, Math.max(MIN_W, s.w + dx));
                    if (edge.includes('s')) hh = Math.min(ch - s.y, Math.max(MIN_H, s.h + dy));
                    if (edge.includes('w')) {
                        const nx = Math.max(0, Math.min(s.x + dx, s.x + s.w - MIN_W));
                        w = s.w + (s.x - nx);
                        x = nx;
                    }
                    if (edge.includes('n')) {
                        const ny = Math.max(0, Math.min(s.y + dy, s.y + s.h - MIN_H));
                        hh = s.h + (s.y - ny);
                        y = ny;
                    }
                    win.setRect({ x, y, w, h: hh });
                };
            }, `resizing-win resize-${edge}`);
        }

        wins.push(win);
        activate(win);
        return win;
    }

    function drag(handle, begin, cls) {
        handle.addEventListener('pointerdown', e => {
            if (e.button !== 0 || e.target.closest('button')) return;
            e.preventDefault();
            const sx = e.clientX;
            const sy = e.clientY;
            const move = begin(e);
            const classes = cls.split(' ');
            document.body.classList.add(...classes);
            const onMove = ev => move(ev.clientX - sx, ev.clientY - sy);
            const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                window.removeEventListener('pointercancel', onUp);
                document.body.classList.remove(...classes);
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            window.addEventListener('pointercancel', onUp);
        });
    }

    // Holder vinduerne inden for siden, når browservinduet ændrer størrelse – og
    // giver dem deres valgte størrelse igen, når der bliver plads
    const ro = new ResizeObserver(() => wins.forEach(w => w.refit()));
    ro.observe(canvas);

    return {
        add,
        activate,
        wins,
        destroy: () => {
            ro.disconnect();
            [...wins].forEach(w => w.remove());
        },
    };
}
