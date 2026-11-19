// Værktøjsfanen "Opret entitet".
//
// Entitetstyperne følger SAM-manualen ("Oprettelse af entiteter i AarhusArkivet"):
// felterne med en globus (Samling, Arkivskaber, Kreativ skaber, Person,
// Organisation, Stedsangivelse, Begivenhed og Genstand) henter deres værdier fra
// entiteter af typerne Organisation, Person, Samling, Stedsangivelse,
// Begivenhed og Genstand. Entiteterne gemmes i browseren.

import { h } from './util.js';
import { categoryDrop } from './catdrop.js';

export const ENTITY_TYPES = ['Person', 'Organisation', 'Stedsangivelse', 'Begivenhed', 'Genstand', 'Samling'];
const DEFINITE = { Person: 'Personen', Organisation: 'Organisationen', Stedsangivelse: 'Stedsangivelsen', Begivenhed: 'Begivenheden', Genstand: 'Genstanden', Samling: 'Samlingen' };
const KEY = 'stads-prototype:entiteter';

export function loadEntities() {
    try {
        const list = JSON.parse(localStorage.getItem(KEY));
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

function saveEntities(list) {
    try {
        localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
        /* ignorer */
    }
}

export function entityPanel({ user }) {
    const typeHidden = h('input', { type: 'hidden', value: '' });
    const typeDrop = categoryDrop(
        typeHidden,
        ENTITY_TYPES.map(t => [t]),
        { id: 'entity-type', label: 'Entitetstype', placeholder: 'Vælg type …' },
    );
    const name = h('input', { type: 'text', id: 'entity-name', class: 'entity-name', autocomplete: 'off', placeholder: 'Navn på den nye entitet' });
    const status = h('div', { class: 'entity-status', role: 'status', 'aria-live': 'polite' });
    const btn = h('button', { type: 'button', class: 'btn btn-primary entity-create' }, 'Opret entitet');

    const typeErr = h('div', { class: 'entity-error' });
    const nameErr = h('div', { class: 'entity-error' });

    function create() {
        const type = ENTITY_TYPES.find(t => t.toLocaleLowerCase('da') === typeHidden.value.trim().toLocaleLowerCase('da'));
        const n = name.value.trim();
        typeErr.textContent = type ? '' : 'Vælg hvilken type entitet der skal oprettes.';
        nameErr.textContent = n ? '' : 'Skriv navnet på entiteten.';
        status.replaceChildren();
        if (!type) return typeDrop.querySelector('input').focus();
        if (!n) return name.focus();
        const list = loadEntities();
        if (list.some(e => e.type === type && e.name.toLocaleLowerCase('da') === n.toLocaleLowerCase('da'))) {
            nameErr.textContent = `Der findes allerede en ${type.toLocaleLowerCase('da')} med navnet “${n}”.`;
            return name.focus();
        }
        list.push({ id: Math.max(0, ...list.map(e => e.id || 0)) + 1, type, name: n, createdBy: user.id, created: new Date().toISOString().slice(0, 10) });
        saveEntities(list);
        status.replaceChildren(
            h('span', { class: 'entity-check', 'aria-hidden': 'true' }, '✓'),
            h('span', {}, `${DEFINITE[type]} “${n}” er oprettet`),
        );
        name.value = '';
        name.focus();
    }
    btn.addEventListener('click', create);
    name.addEventListener('keydown', e => e.key === 'Enter' && (e.preventDefault(), create()));
    name.addEventListener('input', () => {
        nameErr.textContent = '';
        status.replaceChildren();
    });
    typeHidden.addEventListener('input', () => {
        typeErr.textContent = '';
        status.replaceChildren();
    });

    return h(
        'div',
        { class: 'tool-panel entity-panel' },
        h('div', { class: 'field entity-field' }, h('label', { for: 'entity-type' }, 'Type'), h('div', { class: 'field-box' }, typeDrop), typeErr),
        h('div', { class: 'field entity-field' }, h('label', { for: 'entity-name' }, 'Navn'), h('div', { class: 'field-box' }, name), nameErr),
        h('div', { class: 'entity-actions' }, btn, status),
    );
}
