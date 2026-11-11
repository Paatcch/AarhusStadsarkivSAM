// Registreringer gemmes lokalt i browseren (localStorage).
// Første gang siden åbnes, oprettes eksempeldata.

import { INDHOLDSTYPER, EMNER, OPHAVSRETSSTATUS } from './schema.js';

const KEY = 'stads-prototype:registreringer:v1';
let cache = null;

export function getRegistrations() {
    if (!cache) {
        try {
            cache = JSON.parse(localStorage.getItem(KEY));
        } catch {
            cache = null;
        }
        if (!Array.isArray(cache)) {
            cache = seed();
            persist();
        }
    }
    return cache;
}

export function getRegistration(key) {
    return getRegistrations().find(r => r.key === key) || null;
}

export function saveRegistration(reg) {
    const list = getRegistrations();
    const i = list.findIndex(r => r.key === reg.key);
    if (i >= 0) list[i] = reg;
    else list.push(reg);
    persist();
}

export function resetData() {
    cache = seed();
    persist();
}

function persist() {
    try {
        localStorage.setItem(KEY, JSON.stringify(cache));
    } catch {
        /* fx privat browsing – data lever så kun i hukommelsen */
    }
}

// ---------------------------------------------------------------- Eksempeldata

function rng(seedNum) {
    let a = seedNum >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const FOTO_NAVNE = [
    'Portræt af Jens Jensen',
    'Udsigt over Aarhus Havn',
    'Rådhuspladsen set fra syd',
    'Gadebillede fra Frederiksbjerg',
    'Arbejdere ved fabrikken',
    'Indvielse af Ringgaden',
    'Luftfoto af Finnebyen',
    'Familie foran hus på Vestergade',
    'Sporvogn på Banegårdspladsen',
    'Skoleklasse i Møllevangen',
];

const DOK_NAVNE = [
    'Forhandlingsprotokol',
    'Kassebog',
    'Vedtægter',
    'Medlemsliste',
    'Korrespondance',
    'Regnskaber',
    'Årsberetning',
    'Mødereferater',
    'Hovedbog',
    'Bygningstegninger',
    'Jubilæumsskrift',
    'Sange fra jubilæer',
];

const ABSTRAKTER = [
    'Referater af bestyrelsesmøder, generalforsamlinger og fællesmøder.',
    'Indeholder løbende årsopgørelser.',
    'Motivet er taget fra første sal.',
    '',
    '',
];

function makeJobs(count, { arkivskaber, kind, created, owner }, rand) {
    const pool = kind === 'foto' ? FOTO_NAVNE : DOK_NAVNE;
    const pick = arr => arr[Math.floor(rand() * arr.length)];
    const startYear = 1890 + Math.floor(rand() * 90);
    const typer = kind === 'foto' ? INDHOLDSTYPER.slice(0, 3) : INDHOLDSTYPER.slice(3);
    const typeForAll = pick(typer);
    const jobs = [];
    for (let i = 0; i < count; i++) {
        const round = Math.floor(i / pool.length);
        const name = pool[i % pool.length] + (round ? ` ${round + 1}` : '');
        const year = startYear + Math.floor(i / 3);
        jobs.push({
            id: i + 1,
            name,
            fields: {
                indholdstype: rand() < 0.75 ? typeForAll : pick(typer),
                arkivskaber,
                overskrift: name,
                abstrakt: pick(ABSTRAKTER),
                startdato: `${year}`,
                slutdato: `${year + Math.floor(rand() * 4)}`,
                emne: rand() < 0.6 ? EMNER[0] : pick(EMNER),
                oprettelsesdato: created,
                oprettetAf: owner,
                opdateringsdato: created,
                opdateretAf: owner,
                kurator: 'Aarhus Stadsarkiv',
                tilgaengelighed: 'Under proces',
                ophavsretsstatus: kind === 'foto' ? OPHAVSRETSSTATUS[4] : OPHAVSRETSSTATUS[6],
            },
        });
    }
    return jobs;
}

function seed() {
    const rand = rng(20260608);
    // [titel, oprettet, arkivID, ejer, antal jobs, låst, status, type, gruppe]
    const rows = [
        ['Peter Johansen Larsen', '2026-06-08', '91+00412', 'CJK', 12, true, 'aktiv', 'foto'],
        ['Stadsarkitektens Kontor 1', '2026-05-21', '91+00398', 'CJK', 27, true, 'aktiv', 'dok', 'Stadsarkitektens Kontor'],
        ['Stadsarkitektens Kontor 2', '2026-05-22', '91+00399', 'CJK', 44, true, 'aktiv', 'dok', 'Stadsarkitektens Kontor'],
        ['Stadsarkitektens Kontor 3', '2026-05-26', '91+00400', 'CJK', 15, true, 'aktiv', 'foto', 'Stadsarkitektens Kontor'],
        ['smart - Jan Mikkelsen', '2026-06-02', '91+00405', 'CJK', 6, false, 'aktiv', 'foto'],
        ['Finnebyen', '2026-04-14', '91+00377', 'CJK', 124, true, 'aktiv', 'foto'],
        ['Poul-Erik Justenborg', '2026-03-30', '91+00361', 'CJK', 15, true, 'aktiv', 'dok'],
        ['Kim Haugaard', '2026-06-10', '91+00414', 'CJK', 56, false, 'aktiv', 'foto'],

        ['Aarhus Oliefabrik A/S', '2026-02-11', '91+00340', 'TNK', 34, true, 'aktiv', 'dok'],
        ['Dansk Metal Aarhus', '2026-05-02', '91+00385', 'JMB', 18, false, 'aktiv', 'dok'],
        ['Handicaprådet i Aarhus Kommune', '2026-01-19', '91+00322', 'CBC', 9, true, 'aktiv', 'dok'],
        ['Aarhus Festuge 1', '2026-04-03', '91+00369', 'TNK', 21, false, 'aktiv', 'foto', 'Aarhus Festuge'],
        ['Aarhus Festuge 2', '2026-04-07', '91+00371', 'TNK', 11, false, 'aktiv', 'foto', 'Aarhus Festuge'],
        ['Samaritterklubben på Aarhus Oliefabrik', '2026-02-12', '91+00341', 'JMB', 5, false, 'aktiv', 'dok'],
        ['Din Salling Historie', '2026-03-08', '91+00352', 'CBC', 40, true, 'aktiv', 'foto'],

        ['Dansk Beklædningsarbejderforbund', '2025-11-20', '91+00290', 'CJK', 22, true, 'korrektur', 'dok'],
        ['Stadsingeniørens Billedsamling', '2025-12-04', '91+00301', 'TNK', 40, true, 'korrektur', 'foto'],
        ['Rømerhus', '2026-01-07', '91+00315', 'JMB', 7, false, 'korrektur', 'foto'],
    ];
    return rows.map(([title, created, id, owner, jobs, locked, status, kind, group], i) => {
        const arkivskaber = group || title;
        return {
            key: `r${i + 1}`,
            title,
            created,
            id,
            owner,
            locked,
            status,
            group: group || null,
            jobs: makeJobs(jobs, { arkivskaber, kind, created, owner }, rand),
        };
    });
}
