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
    const ids = new Set();
    // Afsnittene (= navigationens titler) kan omdøbes, flyttes, tilføjes og fjernes
    const sections = (tpl.sections || [])
        .filter(s => s && s.id && !ids.has(s.id) && ids.add(s.id))
        .map(s => {
            const std = SECTIONS.find(x => x.id === s.id);
            return {
                id: String(s.id),
                title: String(s.title ?? '').trim() || std?.title || 'Afsnit',
                fields: (s.fields || [])
                    .filter(f => FIELD_BY_KEY.has(f.key) && !seen.has(f.key) && seen.add(f.key))
                    .map(f => ({ key: f.key, hidden: !!f.hidden && !FIELD_BY_KEY.get(f.key).required })),
            };
        });
    if (!sections.length) sections.push({ id: SECTIONS[0].id, title: SECTIONS[0].title, fields: [] });
    // Felter der mangler (fx nye felter), sættes ind i deres oprindelige afsnit – eller det første
    for (const s of SECTIONS) {
        const sec = sections.find(x => x.id === s.id) || sections[0];
        for (const f of s.fields) if (!seen.has(f.key)) sec.fields.push({ key: f.key, hidden: false });
    }
    return { id: tpl.id, name: tpl.name || 'Skabelon', builtin: !!tpl.builtin, sections };
}

/** Nyt (tomt) afsnit til en skabelon. */
export function newSection(title = 'Nyt afsnit') {
    return { id: `sec-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, title, fields: [] };
}

/** Skabelonen med dette id (eller den aktive / standard). */
export function templateById(userId, id) {
    const s = loadTemplates(userId);
    return s.templates.find(t => t.id === id) || s.templates.find(t => t.id === s.active) || s.templates[0];
}

/** Gem en ny skabelon ud fra en eksisterende og et sæt skjulte felter ("Gem skabelon" i skemaet). */
export function addTemplate(userId, { name, base, hidden }) {
    const state = loadTemplates(userId);
    const b = normalize(base || standardTemplate());
    const tpl = normalize({
        ...structuredClone(b),
        id: `tpl-${Date.now().toString(36)}`,
        name,
        builtin: false,
        sections: b.sections.map(s => ({ ...s, fields: s.fields.map(f => ({ key: f.key, hidden: hidden.has(f.key) })) })),
    });
    state.templates.push(tpl);
    saveTemplates(userId, state);
    return tpl;
}

export function deleteTemplate(userId, id) {
    const state = loadTemplates(userId);
    const tpl = state.templates.find(t => t.id === id);
    if (!tpl || tpl.builtin) return false;
    state.templates = state.templates.filter(t => t.id !== id);
    if (state.active === id) state.active = STANDARD_ID;
    saveTemplates(userId, state);
    return true;
}

export function hiddenKeys(tpl) {
    return new Set(normalize(tpl).sections.flatMap(s => s.fields.filter(f => f.hidden).map(f => f.key)));
}

// ---------------------------------------------------------------- Skjulte felter pr. registreringsskema
// Brugeren kan skjule felter direkte i skemaet (de tre prikker › Skjul felt) og
// lægge en skabelon på. Det huskes pr. bruger og registrering i browseren.
const layoutKey = (userId, regKey) => `stads-prototype:layout:${userId}:${regKey}`;

// Skabelonen gemmes pr. registreringsskema (registrering): Map(jobId -> { templateId, hidden: Set }).
// Nøglen 'default' bruges til registreringer der ikke har deres egen (fx data fra før).
export function loadJobLayouts(userId, regKey) {
    const map = new Map();
    try {
        const v = JSON.parse(localStorage.getItem(layoutKey(userId, regKey)));
        if (v && Array.isArray(v.hidden)) map.set('default', { templateId: v.templateId || null, hidden: new Set(v.hidden) });
        if (v && v.jobs && typeof v.jobs === 'object')
            for (const [id, l] of Object.entries(v.jobs)) map.set(id === 'default' ? id : Number(id), { templateId: l.templateId || null, hidden: new Set(l.hidden || []) });
    } catch {
        /* ignorer */
    }
    return map;
}

export function saveJobLayouts(userId, regKey, map) {
    const jobs = {};
    for (const [id, l] of map) jobs[id] = { templateId: l.templateId, hidden: [...l.hidden] };
    try {
        localStorage.setItem(layoutKey(userId, regKey), JSON.stringify({ jobs }));
    } catch {
        /* ignorer */
    }
}

/**
 * Afsnit klar til skemaet: [{ id, title, fields: [feltdefinition + hidden] }]
 * hidden (valgfri): de skjulte felter i stedet for skabelonens egne.
 */
export function resolveSections(tpl, hidden = null) {
    return normalize(tpl).sections.map(s => ({
        id: s.id,
        title: s.title,
        fields: s.fields.map(f => {
            const def = FIELD_BY_KEY.get(f.key);
            return { ...def, hidden: hidden ? hidden.has(f.key) && !def.required : f.hidden };
        }),
    }));
}

export function hiddenCount(tpl) {
    return resolveSections(tpl).reduce((n, s) => n + s.fields.filter(f => f.hidden).length, 0);
}

export function fieldDef(key) {
    return FIELD_BY_KEY.get(key);
}
