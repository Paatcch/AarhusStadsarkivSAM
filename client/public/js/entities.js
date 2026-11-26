// Entiteter og værktøjsfanen "Opret entitet".
//
// Entitetstyperne følger SAM-manualen ("Oprettelse af entiteter i AarhusArkivet"):
// felterne med en globus (Samling, Arkivskaber, Kreativ skaber, Person,
// Organisation, Stedsangivelse, Begivenhed og Genstand) henter deres værdier fra
// entiteter af typerne Organisation, Person, Samling, Stedsangivelse,
// Begivenhed og Genstand.
//
// En entitet kan have et eller flere alias (fx et tidligere navn). Entiteter der
// oprettes, gemmes på serveren (/api/entities), så de er tilgængelige for alle
// brugere og i hele systemet. Er serveren ikke tilgængelig, gemmes de i browseren
// og sendes til serveren næste gang.

import { h } from './util.js';
import { categoryDrop } from './catdrop.js';

export const ENTITY_TYPES = ['Person', 'Organisation', 'Stedsangivelse', 'Begivenhed', 'Genstand', 'Samling'];
const DEFINITE = { Person: 'Personen', Organisation: 'Organisationen', Stedsangivelse: 'Stedsangivelsen', Begivenhed: 'Begivenheden', Genstand: 'Genstanden', Samling: 'Samlingen' };
const INDEFINITE = { Person: 'en person', Organisation: 'en organisation', Stedsangivelse: 'en stedsangivelse', Begivenhed: 'en begivenhed', Genstand: 'en genstand', Samling: 'en samling' };
const LOCAL_KEY = 'stads-prototype:entiteter'; // ikke-sendte (og tidligere lokalt oprettede) entiteter
const CACHE_KEY = 'stads-prototype:entiteter-server';

const fold = s => String(s ?? '').trim().toLocaleLowerCase('da');

// Eksisterende entiteter (dem der allerede bruges i eksempeldataene + nogle flere).
const SEED = [
    ['Organisation', 'Aarhus Stadsarkiv', ['Stadsarkivet', 'Aarhus Byhistoriske Arkiv']],
    ['Organisation', 'Aarhus Teater', ['Aarhus Theater']],
    ['Organisation', 'Skejby Kirke'],
    ['Organisation', 'Stadsarkitektens Kontor', ['Stadsarkitekten']],
    ['Organisation', 'Aarhus Oliefabrik A/S', ['Aarhus Oliefabrik', 'Århus Oliefabrik']],
    ['Organisation', 'Dansk Metal Aarhus', ['Metal Aarhus', 'Dansk Metalarbejderforbund Aarhus']],
    ['Organisation', 'Handicaprådet i Aarhus Kommune', ['Handicaprådet']],
    ['Organisation', 'Aarhus Festuge', ['Festugen']],
    ['Organisation', 'Samaritterklubben på Aarhus Oliefabrik'],
    ['Organisation', 'Din Salling Historie'],
    ['Organisation', 'Dansk Beklædningsarbejderforbund', ['Beklædningsarbejderforbundet']],
    ['Organisation', 'Rømerhus'],
    ['Organisation', 'Finnebyen'],
    ['Organisation', 'smart - Jan Mikkelsen'],
    ['Organisation', 'Aarhus Arbejderforening', ['Arbejderforeningen af 1860']],
    ['Organisation', 'Aarhus Kommune', ['Århus Kommune']],
    ['Organisation', 'Aarhus Universitet', ['AU']],
    ['Organisation', 'TestFirmaCorp', ['TestFirma']],
    ['Person', 'Peter Johansen Larsen'],
    ['Person', 'Poul-Erik Justenborg'],
    ['Person', 'Kim Haugaard'],
    ['Person', 'Jens Jensen'],
    ['Person', 'Jan Mikkelsen'],
    ['Person', 'Alfred Cohn'],
    ['Person', 'Vilhelm Birch'],
    ['Person', 'Charles Scwanenflügel', ['Charles Schwanenflügel']],
    ['Person', 'Ernst Peter Weis', ['E.P. Weis']],
    ['Person', 'Christian Jensen Kallensen'],
    ['Stedsangivelse', 'Aarhus', ['Århus']],
    ['Stedsangivelse', 'Skejby'],
    ['Stedsangivelse', 'Finnebyen'],
    ['Stedsangivelse', 'Frederiksbjerg'],
    ['Stedsangivelse', 'Aarhus Havn'],
    ['Stedsangivelse', 'Rådhuspladsen'],
    ['Stedsangivelse', 'Vestergade'],
    ['Stedsangivelse', 'Møllevangen'],
    ['Begivenhed', 'Aarhus Festuge 1965'],
    ['Begivenhed', 'Indvielse af Ringgaden'],
    ['Begivenhed', 'Landsudstillingen 1909'],
    ['Genstand', 'Døbefont'],
    ['Genstand', 'Sporvogn'],
    ['Samling', 'Stadsingeniørens Billedsamling'],
    ['Samling', 'Frederiksbjerg Lokalhistoriske Samling'],
    ['Samling', 'Aarhus Stadsarkivs Billedsamling'],
].map(([type, name, aliases = []], i) => ({ id: `seed-${i + 1}`, type, name, aliases, seed: true }));

function readJson(key) {
    try {
        const v = JSON.parse(localStorage.getItem(key));
        return Array.isArray(v) ? v : [];
    } catch {
        return [];
    }
}
function writeJson(key, list) {
    try {
        localStorage.setItem(key, JSON.stringify(list));
    } catch {
        /* ignorer */
    }
}

let server = readJson(CACHE_KEY);
let local = readJson(LOCAL_KEY).map(e => ({ ...e, aliases: e.aliases || [] }));

/** Alle entiteter: eksisterende + oprettede (på serveren eller kun lokalt endnu). */
export function allEntities() {
    const out = [...SEED];
    const seen = new Set(out.map(e => `${e.type}|${fold(e.name)}`));
    for (const e of [...server, ...local]) {
        const k = `${e.type}|${fold(e.name)}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ ...e, aliases: e.aliases || [] });
    }
    return out;
}
export const loadEntities = allEntities;

export function entitiesOfType(types) {
    const set = new Set(types);
    return allEntities().filter(e => set.has(e.type));
}

function changed() {
    window.dispatchEvent(new CustomEvent('entities-changed'));
}

/** Henter entiteterne fra serveren og sender dem, der kun er oprettet lokalt. */
export async function syncEntities() {
    try {
        for (const e of [...local]) {
            const res = await fetch('/api/entities', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(e) });
            if (res.ok || res.status === 409) local = local.filter(x => x !== e);
        }
        writeJson(LOCAL_KEY, local);
        const res = await fetch('/api/entities');
        if (!res.ok) throw new Error(res.statusText);
        server = await res.json();
        writeJson(CACHE_KEY, server);
        changed();
    } catch {
        /* serveren svarer ikke – brug det vi har */
    }
}
syncEntities();

// Den entitet brugeren senest har oprettet – den står øverst, når man klikker i et entitetsfelt
const LAST_KEY = 'stads-prototype:senest-oprettede-entitet';
export function lastCreatedEntity() {
    try {
        return JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
    } catch {
        return null;
    }
}
function rememberCreated(e) {
    try {
        localStorage.setItem(LAST_KEY, JSON.stringify({ type: e.type, name: e.name }));
    } catch {
        /* ingen lagerplads */
    }
}

/**
 * Opretter en entitet. Returnerer { entity } eller { error }.
 */
export async function createEntity(args) {
    const res = await createEntityInner(args);
    if (res.entity) rememberCreated(res.entity);
    return res;
}
async function createEntityInner({ type, name, aliases = [], user }) {
    const existing = allEntities().find(e => e.type === type && fold(e.name) === fold(name));
    if (existing) return { error: `Der findes allerede ${INDEFINITE[type]} med navnet “${existing.name}”.` };
    const entity = { type, name, aliases, createdBy: user?.id || '', created: new Date().toISOString().slice(0, 10) };
    try {
        const res = await fetch('/api/entities', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entity) });
        if (res.status === 409) {
            await syncEntities();
            return { error: `Der findes allerede ${INDEFINITE[type]} med navnet “${name}”.` };
        }
        if (!res.ok) throw new Error(res.statusText);
        const saved = await res.json();
        server = [...server.filter(e => e.id !== saved.id), saved];
        writeJson(CACHE_KEY, server);
        changed();
        return { entity: saved };
    } catch {
        // Ingen forbindelse: gem lokalt, og send til serveren senere
        const saved = { ...entity, id: `local-${Date.now().toString(36)}` };
        local.push(saved);
        writeJson(LOCAL_KEY, local);
        changed();
        return { entity: saved, offline: true };
    }
}

/** Entiteten med præcis dette navn (uden forskel på store/små bogstaver). */
export function findByName(types, text) {
    const t = fold(text);
    return t ? entitiesOfType(types).find(e => fold(e.name) === t) || null : null;
}
/** Entiteten som har teksten som alias ("mente du …?"). */
export function findByAlias(types, text) {
    const t = fold(text);
    return t ? entitiesOfType(types).find(e => e.aliases.some(a => fold(a) === t)) || null : null;
}

// ---------------------------------------------------------------- Værktøjsfanen
export function entityPanel({ user }) {
    const typeHidden = h('input', { type: 'hidden', value: '' });
    const typeDrop = categoryDrop(
        typeHidden,
        ENTITY_TYPES.map(t => [t]),
        { id: 'entity-type', label: 'Entitetstype', placeholder: 'Vælg type …' },
    );
    const name = h('input', { type: 'text', id: 'entity-name', class: 'entity-name', autocomplete: 'off', placeholder: 'Navn på den nye entitet' });
    const alias = h('input', {
        type: 'text',
        id: 'entity-alias',
        class: 'entity-name entity-alias',
        autocomplete: 'off',
        placeholder: 'Fx et tidligere navn (valgfrit)',
        'aria-describedby': 'entity-alias-help',
    });
    const status = h('div', { class: 'entity-status', role: 'status', 'aria-live': 'polite' });
    const btn = h('button', { type: 'button', class: 'btn btn-primary entity-create' }, 'Opret entitet');
    const formErr = h('div', { class: 'entity-error entity-form-error', role: 'alert' });

    let statusTimer = 0;
    function clearStatus() {
        clearTimeout(statusTimer);
        status.replaceChildren();
    }

    const typeBox = h('div', { class: 'field-box' }, typeDrop);
    const nameBox = h('div', { class: 'field-box' }, name);

    async function create() {
        const type = ENTITY_TYPES.find(t => fold(t) === fold(typeHidden.value));
        const n = name.value.trim().replace(/\s+/g, ' ');
        const aliases = alias.value
            .split(/[;,]/)
            .map(a => a.trim().replace(/\s+/g, ' '))
            .filter(a => a && fold(a) !== fold(n))
            .filter((a, i, arr) => arr.findIndex(b => fold(b) === fold(a)) === i);
        clearStatus();
        typeBox.classList.toggle('missing', !type);
        nameBox.classList.toggle('missing', !n);
        // Mangler der noget, vises en lille fejlmeddelelse
        if (!type || !n) {
            const missing = [!type && 'type', !n && 'navn'].filter(Boolean).join(' og ');
            formErr.textContent = `Udfyld de manglende felter: ${missing}.`;
            return (type ? name : typeDrop.querySelector('input')).focus();
        }
        formErr.textContent = '';
        btn.disabled = true;
        const res = await createEntity({ type, name: n, aliases, user });
        btn.disabled = false;
        if (res.error) {
            formErr.textContent = res.error;
            nameBox.classList.add('missing');
            return name.focus();
        }
        // Lille flueben, der forsvinder igen efter 3 sekunder
        status.replaceChildren(
            h('span', { class: 'entity-check', 'aria-hidden': 'true' }, '✓'),
            h('span', {}, `${DEFINITE[type]} “${n}” er oprettet${aliases.length ? ` (alias: ${aliases.join(', ')})` : ''}`),
        );
        statusTimer = setTimeout(() => status.replaceChildren(), 3000);
        name.value = '';
        alias.value = '';
        name.focus();
    }
    btn.addEventListener('click', create);
    for (const el of [name, alias]) el.addEventListener('keydown', e => e.key === 'Enter' && (e.preventDefault(), create()));
    name.addEventListener('input', () => {
        formErr.textContent = '';
        nameBox.classList.remove('missing');
        clearStatus();
    });
    typeHidden.addEventListener('input', () => {
        formErr.textContent = '';
        typeBox.classList.remove('missing');
        clearStatus();
    });

    const panel = h(
        'div',
        { class: 'tool-panel entity-panel' },
        h('div', { class: 'field entity-field' }, h('label', { for: 'entity-type' }, 'Type'), typeBox),
        h('div', { class: 'field entity-field' }, h('label', { for: 'entity-name' }, 'Navn'), nameBox),
        h(
            'div',
            { class: 'field entity-field' },
            h('label', { for: 'entity-alias' }, 'Alias (valgfrit)'),
            h('div', { class: 'field-box' }, alias),
            h('p', { class: 'entity-help', id: 'entity-alias-help' }, 'Flere alias adskilles med komma.'),
        ),
        formErr,
        h('div', { class: 'entity-actions' }, btn, status),
    );
    panel.cleanup = () => clearTimeout(statusTimer);
    return panel;
}
