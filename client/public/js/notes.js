// Noter til registreringer (værktøjsfanen "Noter").
//
// Data på registreringen:
//   job.note          – jobbets egen note (HTML)
//   reg.noteGroups    – fælles noter: [{ id, jobIds: [..], html }]
//
// Regler (SPEC.md):
//  - Ét job valgt: noten skrives til det job. Fælles noter, som jobbet er med i,
//    vises også – sammen med hvilke jobs noten deles med.
//  - Flere jobs valgt: der skrives en fælles note til netop de jobs.
//  - En note slettes ved at slette teksten. Slettes en fælles note mens hele
//    gruppen er markeret, slettes den hos alle; slettes den mens ét job er
//    markeret, slettes den kun for det job.
//  - Fed, kursiv, understreget (også Ctrl+B/I/U) og punktopstilling.

import { h } from './util.js';
import { icons } from './icons.js';

// ---------------------------------------------------------------- HTML

const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'BR', 'DIV', 'P']);

/** Fjerner alt andet end den simple formatering, noterne må indeholde. */
export function sanitize(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html || '';
    const clean = node => {
        for (const child of [...node.childNodes]) {
            if (child.nodeType === Node.TEXT_NODE) continue;
            if (child.nodeType !== Node.ELEMENT_NODE) {
                child.remove();
                continue;
            }
            clean(child);
            if (ALLOWED.has(child.tagName)) {
                for (const a of [...child.attributes]) child.removeAttribute(a.name);
            } else {
                child.replaceWith(...child.childNodes); // behold teksten, drop tagget
            }
        }
    };
    clean(tpl.content);
    return tpl.innerHTML;
}

export function isEmpty(html) {
    if (!html) return true;
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    return !tpl.content.textContent.trim();
}

// ---------------------------------------------------------------- Data

const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));

export function groupsFor(reg, jobId) {
    return (reg.noteGroups || []).filter(g => g.jobIds.includes(jobId));
}

/** Noter til felter i skemaet: reg.fieldNotes = [{ id, key, jobIds, html }] */
export function fieldNotesFor(reg, jobIds, key = null) {
    const ids = new Set(jobIds);
    return (reg.fieldNotes || []).filter(n => (key == null || n.key === key) && n.jobIds.some(id => ids.has(id)));
}

/** Opretter en (tom) note til et felt for de valgte jobs. Returnerer noten. */
export function addFieldNote(reg, key, jobIds) {
    reg.fieldNotes ||= [];
    const id = Math.max(0, ...reg.fieldNotes.map(n => n.id)) + 1;
    const note = { id, key, jobIds: [...jobIds], html: '' };
    reg.fieldNotes.push(note);
    return note;
}

/** Fjerner tomme feltnoter (en note slettes ved at slette teksten). Returnerer true hvis noget blev fjernet. */
export function pruneFieldNotes(reg) {
    const before = (reg.fieldNotes || []).length;
    reg.fieldNotes = (reg.fieldNotes || []).filter(n => !isEmpty(n.html) && n.jobIds.length);
    return reg.fieldNotes.length !== before;
}

export function hasNote(reg, job) {
    return !isEmpty(job.note) || groupsFor(reg, job.id).length > 0 || fieldNotesFor(reg, [job.id]).some(n => !isEmpty(n.html));
}

// ---------------------------------------------------------------- Editor

function editor({ html, placeholder, label, onInput }) {
    const el = h('div', {
        class: 'note-editor',
        contenteditable: 'true',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        'data-placeholder': placeholder,
        spellcheck: 'true',
        lang: 'da',
    });
    el.innerHTML = sanitize(html);
    // Nye linjer bliver til <div>, så hver linje er sin egen blok (punktopstilling virker pr. linje)
    el.addEventListener('focus', () => document.execCommand('defaultParagraphSeparator', false, 'div'));
    const sync = () => el.classList.toggle('is-empty', isEmpty(el.innerHTML) && !el.querySelector('li'));
    sync();
    el.addEventListener('input', () => {
        sync();
        onInput(isEmpty(el.innerHTML) ? '' : sanitize(el.innerHTML));
    });
    el.addEventListener('keydown', e => {
        const mod = e.ctrlKey || e.metaKey;
        const k = e.key.toLowerCase();
        // Ctrl+B/I/U virker allerede i browseren; vi sørger for at de altid gør det.
        if (mod && !e.shiftKey && ['b', 'i', 'u'].includes(k)) {
            e.preventDefault();
            document.execCommand({ b: 'bold', i: 'italic', u: 'underline' }[k]);
            el.dispatchEvent(new Event('input'));
            formatChanged();
        } else if (mod && e.shiftKey && (k === '8' || k === '*' || k === 'l')) {
            // Ctrl+Shift+8 (som i Word/Google Docs) eller Ctrl+Shift+L: punktopstilling
            e.preventDefault();
            document.execCommand('insertUnorderedList');
            el.dispatchEvent(new Event('input'));
            formatChanged();
        } else if (e.key === ' ' && !mod) {
            // "- " eller "* " i starten af en linje bliver til en punktopstilling
            const sel = getSelection();
            const node = sel.anchorNode;
            if (sel.isCollapsed && node?.nodeType === Node.TEXT_NODE && sel.anchorOffset === 1 && !node.parentElement.closest('li')) {
                const ch = node.textContent[0];
                // Kun hvis tegnet står først på linjen
                const prev = node.previousSibling;
                const atLineStart = !prev || prev.nodeName === 'BR' || /^(DIV|P)$/.test(prev.nodeName);
                if ((ch === '-' || ch === '*') && atLineStart) {
                    e.preventDefault();
                    document.execCommand('delete'); // fjern "-" og behold markøren
                    document.execCommand('insertUnorderedList');
                    el.dispatchEvent(new Event('input'));
                    formatChanged();
                }
            }
        }
    });
    el.addEventListener('paste', e => {
        // Indsæt som ren tekst (ingen fremmed formatering)
        e.preventDefault();
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
    });
    return el;
}

// Fortæller værktøjslinjen at formateringen er ændret (fx Ctrl+B uden at markøren flytter sig),
// så knapperne skifter med det samme.
const FORMAT_EVENT = 'notes:format';
const formatChanged = () => document.dispatchEvent(new Event(FORMAT_EVENT));

function toolbar() {
    const btn = (cmd, label, html, title) =>
        h('button', {
            type: 'button',
            class: 'note-btn',
            'data-cmd': cmd,
            'aria-label': label,
            'aria-pressed': 'false',
            title,
            html,
            onmousedown: e => e.preventDefault(), // behold markøren i noten
            onclick: () => {
                const ed = document.activeElement?.closest?.('.note-editor');
                if (!ed) return;
                document.execCommand(cmd);
                ed.dispatchEvent(new Event('input'));
                updateStates();
            },
        });
    const bar = h(
        'div',
        { class: 'note-toolbar', role: 'toolbar', 'aria-label': 'Formatering' },
        btn('bold', 'Fed', '<b>B</b>', 'Fed (Ctrl+B)'),
        btn('italic', 'Kursiv', '<i>I</i>', 'Kursiv (Ctrl+I)'),
        btn('underline', 'Understreget', '<u>U</u>', 'Understreget (Ctrl+U)'),
        btn('insertUnorderedList', 'Punktopstilling', icons.list, 'Punktopstilling (Ctrl+Shift+8 eller skriv "- ")'),
    );
    function updateStates() {
        const inEditor = document.activeElement?.closest?.('.note-editor');
        bar.querySelectorAll('.note-btn').forEach(b => {
            const on = !!inEditor && document.queryCommandState(b.dataset.cmd);
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', String(on));
        });
    }
    // Opdatér knapperne når markøren flytter sig, når der skrives, og straks efter en genvej.
    const events = ['selectionchange', 'keyup', 'focusin', 'focusout', FORMAT_EVENT];
    events.forEach(ev => document.addEventListener(ev, updateStates));
    bar.cleanup = () => events.forEach(ev => document.removeEventListener(ev, updateStates));
    return bar;
}

// ---------------------------------------------------------------- Panelet

/**
 * reg: registreringen (arbejdskopien)
 * jobs: de valgte jobs i det aktive skema
 * onChange(): kaldes når noter er ændret (markér som ikke gemt)
 * onSelectJobs(ids): markér disse jobs (klik på en fælles note)
 */
export function notesPanel({ reg, jobs, onChange, onSelectJobs, fieldLabel = k => k, onFieldClick = () => {}, focusNoteId = null }) {
    reg.noteGroups ||= [];
    const bar = toolbar();
    const root = h('div', { class: 'notes' });
    root.cleanup = bar.cleanup;
    const label = ids => (ids.length === 1 ? `registrering ${ids[0]}` : `registrering ${ids.slice(0, -1).join(', ')} og ${ids[ids.length - 1]}`);
    const sortIds = ids => [...ids].sort((a, b) => reg.jobs.findIndex(j => j.id === a) - reg.jobs.findIndex(j => j.id === b));

    function render() {
        if (!jobs.length) {
            root.replaceChildren(h('p', { class: 'notes-empty' }, 'Vælg en eller flere registreringer for at skrive en note.'));
            return;
        }
        const parts = [bar];
        if (jobs.length === 1) {
            const job = jobs[0];
            parts.push(
                h('div', { class: 'notes-title' }, h('strong', {}, 'Note'), ` til ${job.name} (${job.id})`),
                editor({
                    html: job.note,
                    label: `Note til ${job.name}`,
                    placeholder: 'Skriv en note til registreringen …',
                    onInput: html => {
                        const had = !isEmpty(job.note);
                        if (html) job.note = html;
                        else delete job.note;
                        onChange({ marksChanged: had !== !!html });
                    },
                }),
            );
            const groups = groupsFor(reg, job.id);
            if (groups.length) {
                parts.push(h('div', { class: 'notes-sub' }, 'Fælles noter'));
                for (const g of groups) {
                    const others = sortIds(g.jobIds.filter(id => id !== job.id));
                    parts.push(
                        h(
                            'section',
                            { class: 'note-group' },
                            h(
                                'button',
                                {
                                    type: 'button',
                                    class: 'note-group-head',
                                    title: 'Markér alle registreringer i gruppen',
                                    onclick: () => onSelectJobs(sortIds(g.jobIds)),
                                },
                                others.length ? `I gruppe med ${label(others)}` : 'Fælles note',
                            ),
                            editor({
                                html: g.html,
                                label: `Fælles note med ${label(others)}`,
                                placeholder: '',
                                onInput: html => {
                                    if (html) {
                                        g.html = html; // teksten er fælles for gruppen
                                        onChange({});
                                        return;
                                    }
                                    // Slettet mens ét job er markeret: kun for dette job
                                    g.jobIds = g.jobIds.filter(id => id !== job.id);
                                    if (!g.jobIds.length) reg.noteGroups.splice(reg.noteGroups.indexOf(g), 1);
                                    onChange({ marksChanged: true });
                                    render();
                                },
                            }),
                        ),
                    );
                }
            }
        } else {
            const ids = sortIds(jobs.map(j => j.id));
            const existing = reg.noteGroups.find(g => sameSet(g.jobIds, ids));
            parts.push(
                h('div', { class: 'notes-title' }, h('strong', {}, 'Fælles note'), ` til ${label(ids)}`),
                h('p', { class: 'notes-help' }, 'Noten tilføjes til hver af de markerede registreringer sammen med oplysningen om, hvilke registreringer den deles med.'),
                editor({
                    html: existing?.html,
                    label: `Fælles note til ${label(ids)}`,
                    placeholder: 'Skriv en fælles note …',
                    onInput: html => {
                        let g = reg.noteGroups.find(x => sameSet(x.jobIds, ids));
                        if (!html) {
                            // Slettet mens hele gruppen er markeret: slettes hos alle
                            if (g) reg.noteGroups.splice(reg.noteGroups.indexOf(g), 1);
                        } else if (g) {
                            g.html = html;
                        } else {
                            const id = Math.max(0, ...reg.noteGroups.map(x => x.id)) + 1;
                            reg.noteGroups.push({ id, jobIds: ids, html });
                        }
                        onChange({ marksChanged: true });
                    },
                }),
            );
        }
        // Noter til felter i skemaet (rødt clips på feltet, image 7)
        const fnotes = fieldNotesFor(reg, jobs.map(j => j.id));
        if (fnotes.length) {
            parts.push(h('div', { class: 'notes-sub' }, 'Noter til felter'));
            for (const n of fnotes) {
                const others = sortIds(n.jobIds.filter(id => !jobs.some(j => j.id === id)));
                const ed = editor({
                    html: n.html,
                    label: `Note til feltet ${fieldLabel(n.key)}`,
                    placeholder: `Skriv en note til feltet ${fieldLabel(n.key)} …`,
                    onInput: html => {
                        const had = !isEmpty(n.html);
                        n.html = html;
                        onChange({ marksChanged: had !== !!html, fieldNotes: true });
                    },
                });
                // Tom note når man forlader den: noten slettes (og clipset forsvinder)
                ed.addEventListener('blur', () => {
                    if (!isEmpty(n.html)) return;
                    setTimeout(() => {
                        if (!reg.fieldNotes?.includes(n) || !isEmpty(n.html)) return;
                        reg.fieldNotes.splice(reg.fieldNotes.indexOf(n), 1);
                        onChange({ marksChanged: true, fieldNotes: true });
                        render();
                    });
                });
                parts.push(
                    h(
                        'section',
                        { class: 'note-field', 'data-note-id': n.id },
                        h(
                            'button',
                            { type: 'button', class: 'note-field-head', title: 'Gå til feltet i skemaet', onclick: () => onFieldClick(n.key) },
                            h('img', { src: '/img/icons/clip_icon_half.svg', alt: '', class: 'note-field-clip' }),
                            fieldLabel(n.key),
                            others.length ? h('span', { class: 'note-field-also' }, ` · også ${label(others)}`) : null,
                        ),
                        ed,
                    ),
                );
            }
        }
        root.replaceChildren(...parts);
    }

    /** Rul ned til en feltnote (og sæt evt. markøren i den). */
    root.showNote = (id, { focus = false } = {}) => {
        const sec = root.querySelector(`.note-field[data-note-id="${id}"]`);
        if (!sec) return;
        sec.scrollIntoView({ block: 'nearest', behavior: focus ? 'auto' : 'smooth' });
        sec.classList.add('flash');
        setTimeout(() => sec.classList.remove('flash'), 900);
        if (focus) {
            const ed = sec.querySelector('.note-editor');
            ed.focus();
            const r = document.createRange();
            r.selectNodeContents(ed);
            r.collapse(false);
            getSelection().removeAllRanges();
            getSelection().addRange(r);
        }
    };

    render();
    if (focusNoteId != null) requestAnimationFrame(() => root.showNote(focusNoteId, { focus: true }));
    return root;
}
