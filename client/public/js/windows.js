// Vindue-baseret gui: små vinduer inde på siden, som kan flyttes (træk i
// titellinjen) og ændres i størrelse (træk i hjørnet). Det vindue man trykker
// på, kommer forrest og får en mørkeblå kant.
//
//   const wm = createWindowing(canvas, { onActivate })
//   const win = wm.add(content, { title, rect: {x,y,w,h}, closable, onClose, kind })
//   win.setTitle(t) · win.remove() · win.rect() · wm.activate(win)

import { h } from './util.js';
import { icons } from './icons.js';

const MIN_W = 240;
const MIN_H = 140;

export function createWindowing(canvas, { onActivate = () => {} } = {}) {
    const wins = [];
    let z = 10;
    let activeWin = null;

    function clampRect(r) {
        const cw = canvas.clientWidth;
        const ch = canvas.clientHeight;
        const w = Math.max(MIN_W, Math.min(r.w, cw));
        const hh = Math.max(MIN_H, Math.min(r.h, ch));
        // Titellinjen skal altid kunne nås
        const x = Math.max(0, Math.min(r.x, cw - Math.min(w, 120)));
        const y = Math.max(0, Math.min(r.y, ch - 34));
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

    function add(content, { title = '', rect, closable = false, onClose = null, kind = '' } = {}) {
        const titleEl = h('span', { class: 'float-title' }, title);
        const closeBtn = closable
            ? h('button', {
                  type: 'button',
                  class: 'pane-close float-close',
                  title: 'Luk dette skema',
                  'aria-label': 'Luk dette skema',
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
        const grip = h('div', { class: 'float-resize', title: 'Træk for at ændre størrelsen', 'aria-hidden': 'true' });
        const el = h('section', { class: `float-win ${kind ? `float-${kind}` : ''}`, role: 'dialog', 'aria-label': title }, bar, body, grip);
        const win = {
            el,
            body,
            kind,
            content,
            setTitle: t => {
                titleEl.textContent = t;
                el.setAttribute('aria-label', t);
            },
            rect: () => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }),
            setRect: r => {
                const c = clampRect(r);
                Object.assign(el.style, { left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.h}px` });
            },
            remove: () => {
                el.remove();
                wins.splice(wins.indexOf(win), 1);
                if (activeWin === win) activeWin = null;
            },
        };
        win.setRect(rect || { x: 24 + wins.length * 28, y: 24 + wins.length * 28, w: 480, h: 420 });
        el.addEventListener('pointerdown', () => activate(win), true);
        el.addEventListener('focusin', () => activate(win));

        // Flyt: træk i titellinjen
        drag(bar, e => {
            const start = win.rect();
            return (dx, dy) => win.setRect({ ...start, x: start.x + dx, y: start.y + dy });
        }, 'moving-win');
        // Størrelse: træk i hjørnet
        drag(grip, () => {
            const start = win.rect();
            return (dx, dy) => win.setRect({ ...start, w: start.w + dx, h: start.h + dy });
        }, 'resizing-win');

        canvas.append(el);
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
            document.body.classList.add(cls);
            const onMove = ev => move(ev.clientX - sx, ev.clientY - sy);
            const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                window.removeEventListener('pointercancel', onUp);
                document.body.classList.remove(cls);
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            window.addEventListener('pointercancel', onUp);
        });
    }

    // Holder vinduerne inden for siden, når browservinduet ændrer størrelse
    const ro = new ResizeObserver(() => wins.forEach(w => w.setRect(w.rect())));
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
