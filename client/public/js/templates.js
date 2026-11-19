// Skabeloner for registreringsskemaet (Indstillinger › Skabeloner).
//
// En skabelon bestemmer rækkefølgen og navnene på afsnittene (= navigationens
// titler), rækkefølgen af felterne i hvert afsnit, og hvilke felter der er
// skjult. Obligatoriske felter kan ikke skjules. Skabelonerne gemmes pr. bruger
// i browseren, og brugeren kan gemme flere og vælge hvilken der bruges.

import { SECTIONS } from './schema.js';

export const STANDARD_ID = 'standard';
const storeKey = userId => `stads-prototype:skabeloner:${userId}`;

const FIELD_BY_KEY = new Map(SECTIONS.flatMap(s => s.fields.map(f => [f.key, { ...f, section: s.id }])));

export function standardTemplate() {
    return {
        id: STANDARD_ID,
        name: 'Standard (SAM)',
        builtin: true,
        sections: SECTIONS.map(s => ({ id: s.id, title: s.title, fields: s.fields.map(f => ({ key: f.key, hidden: false })) })),
    };
}

export function loadTemplates(userId) {
    let data = null;
    try {
        data = JSON.parse(localStorage.getItem(storeKey(userId)));
    } catch {
        data = null;
    }
    const custom = Array.isArray(data?.templates) ? data.templates.filter(t => t && t.id !== STANDARD_ID) : [];
    const templates = [standardTemplate(), ...custom.map(normalize)];
    const active = templates.some(t => t.id === data?.active) ? data.active : STANDARD_ID;
    return { active, templates };
}

export function saveTemplates(userId, state) {
    const custom = state.templates.filter(t => !t.builtin);
    try {
        localStorage.setItem(storeKey(userId), JSON.stringify({ active: state.active, templates: custom }));
    } catch {
        /* ignorer */
    }
}

export function activeTemplate(userId) {
    const s = loadTemplates(userId);
    return s.templates.find(t => t.id === s.active) || s.templates[0];
}

/**
 * Sørger for at skabelonen indeholder alle felter præcis én gang: ukendte felter
 * fjernes, nye felter (fx tilføjet i en senere version) sættes ind i deres
 * oprindelige afsnit, og obligatoriske felter kan ikke være skjult.
 */
export function normalize(tpl) {
    const seen = new Set();
    const sections = (tpl.sections || [])
        .filter(s => SECTIONS.some(x => x.id === s.id))
        .map(s => ({
            id: s.id,
            title: String(s.title || SECTIONS.find(x => x.id === s.id).title).trim() || SECTIONS.find(x => x.id === s.id).title,
            fields: (s.fields || [])
                .filter(f => FIELD_BY_KEY.has(f.key) && !seen.has(f.key) && seen.add(f.key))
                .map(f => ({ key: f.key, hidden: !!f.hidden && !FIELD_BY_KEY.get(f.key).required })),
        }));
    for (const s of SECTIONS) {
        let sec = sections.find(x => x.id === s.id);
        if (!sec) {
            sec = { id: s.id, title: s.title, fields: [] };
            sections.push(sec);
        }
        for (const f of s.fields) if (!seen.has(f.key)) sec.fields.push({ key: f.key, hidden: false });
    }
    return { id: tpl.id, name: tpl.name || 'Skabelon', builtin: !!tpl.builtin, sections };
}

/** Afsnit klar til skemaet: [{ id, title, fields: [feltdefinition + hidden] }] */
export function resolveSections(tpl) {
    return normalize(tpl).sections.map(s => ({
        id: s.id,
        title: s.title,
        fields: s.fields.map(f => ({ ...FIELD_BY_KEY.get(f.key), hidden: f.hidden })),
    }));
}

export function hiddenCount(tpl) {
    return resolveSections(tpl).reduce((n, s) => n + s.fields.filter(f => f.hidden).length, 0);
}

export function fieldDef(key) {
    return FIELD_BY_KEY.get(key);
}
