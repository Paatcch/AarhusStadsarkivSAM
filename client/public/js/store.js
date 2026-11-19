// Registreringer gemmes lokalt i browseren (localStorage).
// Første gang siden åbnes, oprettes eksempeldata.

import { OLD_VALUES } from './schema.js';

// Eksempelværdier fra listerne på aarhusarkivet.dk (se schema.js).
const FOTO_TYPER = ['Billeder / By- og gadebilleder', 'Billeder / Portræt', 'Billeder / Luftfoto', 'Billeder / Postkort'];
const DOK_TYPER = ['Registre og protokoller / Mødereferater og forhandlingsprotokoller', 'Registre og protokoller / Diverse fortegnelser', 'Statistisk og økonomisk materiale / Regnskaber og budgetmateriale', 'Forskrifter og vedtægter / Vedtægter', 'Manuskripter / Korrespondance', 'Kommunale sager og planer / Emnesager', 'Publikationer / Pjecer, pamfletter'];
const EKSEMPEL_EMNER = ['Kultur og fritid / Folkekultur og dagligdagsliv', 'Samfund / Beskæftigelse og arbejdsløshed', 'Erhverv / Fagforeninger', 'Samfund / Bolig, byggeri og byplanlægning', 'Kultur og fritid / Arkitektur', 'Samfund / Foreninger', 'Erhverv / Detailhandel og service', 'Kultur og fritid'];

// v3: dokument-jobs har en PDF-fil til "Filvisning".
const KEY = 'stads-prototype:registreringer:v3';
let cache = null;

try {
    localStorage.removeItem('stads-prototype:registreringer:v1');
    localStorage.removeItem('stads-prototype:registreringer:v2');
} catch {
    /* ignorer */
}

/** Låste registreringer kan kun åbnes af ejeren. */
export function canOpenRegistration(reg, user) {
    return !reg.locked || reg.owner === user.id;
}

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
        // Værdier fra de gamle rullelister omdannes til listerne fra aarhusarkivet.dk.
        if (migrateOldValues(cache)) persist();
        // "Testbilleder" er erstattet af "Jens Jensen" – fjern den fra gemte data.
        const before = cache.length;
        cache = cache.filter(r => !REMOVED_KEYS.includes(r.key));
        if (cache.length !== before) persist();
        // Nye eksempel-registreringer tilføjes uden at slette det brugeren har lavet.
        for (const extra of extraRegistrations()) {
            const existing = cache.find(r => r.key === extra.key);
            if (!existing) {
                cache.splice(1, 0, extra);
                persist();
                continue;
            }
            if (extra.key !== 'Jens Jensen') continue; // resten gælder kun testregistreringen
            // Administrations-felterne udfyldes også i data der allerede er gemt (kun tomme felter).
            let changed = false;
            for (const job of existing.jobs) {
                // Gamle navne (filnavnet eller "Billed N") omdøbes til "Billede 1, 2, 3" – navne brugeren selv har givet, beholdes.
                let i = TEST_IMAGES.findIndex(f => f.replace(/\.jpg$/i, '') === job.name);
                const old = job.name.match(/^Billed (\d+)$/);
                if (old) i = Number(old[1]) - 1;
                if (i >= 0 && i < TEST_IMAGES.length) {
                    job.name = `Billede ${i + 1}`;
                    changed = true;
                }
                for (const [k, v] of Object.entries(EXTRA_AUTO_FIELDS)) {
                    if (!job.fields[k]) {
                        job.fields[k] = v;
                        changed = true;
                    }
                }
            }
            // Nye jobs i eksempel-registreringen (fx dagbogen) tilføjes med næste ledige ID.
            for (const job of extra.jobs) {
                if (!job.seed || existing.jobs.some(j => j.seed === job.seed)) continue;
                const id = Math.max(0, ...existing.jobs.map(j => j.id)) + 1;
                existing.jobs.push({ ...job, id });
                changed = true;
            }
            if (changed) persist();
        }
    }
    return cache;
}

// Billederne i client/public/job-images/Images-for-test. Intet er udfyldt.
const TEST_IMAGES = [
    '1968xxxx-03-Anny, Bendt og ambassadør Bagger.jpg',
    '1968xxxx-04-Trælasten, Horsens.jpg',
    '1975xxxx-03-Bendt, den svenske ambassadørpar samt Kong Carl Gustav ved Kong Carl Gustavs officielle besøg efter Margrethes tronbestigelse i 1972.jpg',
];

const REMOVED_KEYS = ['testbilleder'];

// Kun administrations-felterne er udfyldt i "Jens Jensen".
const EXTRA_AUTO_FIELDS = {
    oprettelsesdato: '2026-11-12',
    oprettetAf: 'CJK',
    opdateringsdato: '2026-11-12',
    opdateretAf: 'CJK',
};

function extraRegistrations() {
    return [
        {
            key: 'Jens Jensen',
            title: 'Jens Jensen',
            created: '2026-11-12',
            id: '91+00417',
            owner: 'CJK',
            locked: false,
            status: 'aktiv',
            group: null,
            jobs: [
                ...TEST_IMAGES.map((file, i) => ({
                    id: i + 1,
                    name: `Billede ${i + 1}`,
                    fields: { ...EXTRA_AUTO_FIELDS },
                    file: { type: 'image', name: file, src: `/job-images/Images-for-test/${encodeURIComponent(file)}` },
                })),
                // En fysisk dagbog: den har et registreringsjob, men ingen digital fil.
                {
                    id: TEST_IMAGES.length + 1,
                    seed: 'dagbog',
                    name: 'Dagbog',
                    fields: { ...EXTRA_AUTO_FIELDS },
                    file: null,
                },
            ],
        },
        // Færdige registreringer, der har passeret korrektur. De vises ikke under
        // fanerne, men kan genåbnes via Registreringssedler › Genåbn registreringsseddel.
        ...[
            ['faerdig-1', 'Aarhus Arbejderforening', '2025-09-02', '91+00250', 'TNK', 9, 'dok'],
            ['faerdig-2', 'Frederiksbjerg Lokalhistoriske Samling', '2025-10-14', '91+00262', 'CJK', 6, 'foto'],
        ].map(([key, title, created, id, owner, count, kind], i) => ({
            key,
            title,
            created,
            id,
            owner,
            locked: false,
            status: 'faerdig',
            group: null,
            jobs: makeJobs(count, { arkivskaber: title, kind, created, owner }, rng(4242 + i)),
        })),
    ];
}

// ---------------------------------------------------------------- Registreringssedler

/** Næste ledige registreringsID i formatet 91+00000. */
export function nextRegistrationId() {
    const max = Math.max(0, ...getRegistrations().map(r => Number(String(r.id).split('+')[1]) || 0));
    return `91+${String(max + 1).padStart(5, '0')}`;
}

/**
 * Opretter en registreringsseddel (jf. SAM-manualen) – den vises derefter under
 * "Alle registreringer" (og "Mine registreringer" for ejeren).
 */
export function createRegistration({ seddel, createJob, jobName, jobType }, user) {
    const regs = getRegistrations();
    const id = nextRegistrationId();
    let key = `seddel-${id.replace('+', '-')}`;
    while (regs.some(r => r.key === key)) key += '-1';
    const created = seddel.registreringsdato || new Date().toISOString().slice(0, 10);
    const now = new Date().toISOString().slice(0, 10);
    const reg = {
        key,
        title: (createJob && jobName) || seddel.arkivskaber || 'Ny registreringsseddel',
        created,
        id,
        owner: user.id,
        locked: false,
        status: 'aktiv',
        group: null,
        jobType: jobType || 'Normal',
        seddel: { ...seddel, registreringsID: id },
        jobs: createJob
            ? [
                  {
                      id: 1,
                      name: jobName,
                      fields: { arkivskaber: seddel.arkivskaber || '', oprettelsesdato: now, oprettetAf: user.id, opdateringsdato: now, opdateretAf: user.id },
                      file: null,
                  },
              ]
            : [],
    };
    regs.unshift(reg);
    persist();
    return reg;
}

/** Find en registreringsseddel ud fra registreringsID (fx "91+00250", "9100250" eller "250"). */
export function findRegistrationById(input) {
    const digits = String(input || '').replace(/\D/g, '');
    if (!digits) return null;
    const regs = getRegistrations();
    const exact = regs.find(r => String(r.id).replace(/\D/g, '') === digits);
    if (exact) return exact;
    const n = Number(digits);
    const hits = regs.filter(r => Number(String(r.id).split('+')[1]) === n);
    return hits.length === 1 ? hits[0] : null;
}

/**
 * Genåbner en færdig registreringsseddel (har passeret korrektur).
 * Returnerer { reg } eller { error }.
 */
export function reopenRegistration(input) {
    const reg = findRegistrationById(input);
    if (!reg) return { error: 'Der findes ingen registreringsseddel med det registreringsID.' };
    if (reg.status === 'korrektur') return { error: `Registreringsseddel ${reg.id} er stadig i korrektur og kan ikke genåbnes endnu.` };
    if (reg.status !== 'faerdig') return { error: `Registreringsseddel ${reg.id} er ikke færdiggjort – den ligger allerede under Aktuelle jobs.` };
    reg.status = 'aktiv';
    reg.reopened = new Date().toISOString().slice(0, 10);
    persist();
    return { reg };
}

function migrateOldValues(regs) {
    let changed = false;
    for (const reg of regs) {
        for (const job of reg.jobs) {
            for (const [key, map] of Object.entries(OLD_VALUES)) {
                const v = job.fields[key];
                if (v && map[v]) {
                    job.fields[key] = map[v];
                    changed = true;
                }
            }
        }
    }
    return changed;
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

/** Husker hvornår jobs sidst blev åbnet ("Sidst åbnet"-sortering) – gemmes med det samme. */
export function markJobsOpened(regKey, ids, time = Date.now()) {
    const reg = getRegistration(regKey);
    if (!reg) return;
    for (const j of reg.jobs) if (ids.includes(j.id)) j.openedAt = time;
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

// Tekstfiler til dokument-jobs, så "Filvisning" kan vise et miniaturebillede af teksten.
function docText(name, arkivskaber, year) {
    const n = name.replace(/ \d+$/, '');
    let body;
    if (/protokol|referat|beretning/i.test(n)) {
        body = [
            `Mødet afholdtes den 14. marts ${year} i foreningens lokaler. Til stede var formanden og syv medlemmer af bestyrelsen.`,
            '1. Protokollen fra sidste møde blev oplæst og godkendt uden bemærkninger.',
            '2. Kassereren aflagde regnskab for det forløbne kvartal. Regnskabet blev godkendt.',
            '3. Formanden orienterede om forhandlingerne med kommunen om nye lokaler.',
            '4. Eventuelt. Intet.',
            'Mødet hævet kl. 21.30.',
        ];
    } else if (/kassebog|regnskab|hovedbog/i.test(n)) {
        body = [
            'Indtægter',
            'Kontingent fra medlemmer ......... 412,50 kr.',
            'Tilskud fra kommunen ............. 150,00 kr.',
            'Renter ............................... 6,25 kr.',
            'Udgifter',
            'Husleje ............................. 120,00 kr.',
            'Tryksager og porto .................. 38,75 kr.',
            `Beholdning pr. 31. december ${year} .... 410,00 kr.`,
        ];
    } else if (/vedtægt/i.test(n)) {
        body = [
            '§ 1. Foreningens navn er som ovenfor anført, og dens hjemsted er Aarhus.',
            '§ 2. Foreningens formål er at varetage medlemmernes fælles interesser.',
            '§ 3. Som medlem kan optages enhver, der tilslutter sig foreningens formål.',
            '§ 4. Generalforsamlingen er foreningens højeste myndighed.',
        ];
    } else {
        body = [
            `Afskrift af ${n.toLocaleLowerCase('da')} fra ${arkivskaber}.`,
            'Dokumentet er registreret i forbindelse med afleveringen til Aarhus Stadsarkiv og er under gennemgang.',
            'Siderne er nummererede og i god stand. Enkelte sider har marginnoter med blyant.',
        ];
    }
    return [n, arkivskaber, String(year), '', ...body].join('\n');
}

function makeJobs(count, { arkivskaber, kind, created, owner }, rand) {
    const pool = kind === 'foto' ? FOTO_NAVNE : DOK_NAVNE;
    const pick = arr => arr[Math.floor(rand() * arr.length)];
    const startYear = 1890 + Math.floor(rand() * 90);
    const typer = kind === 'foto' ? FOTO_TYPER : DOK_TYPER;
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
                emne: rand() < 0.6 ? EKSEMPEL_EMNER[0] : pick(EKSEMPEL_EMNER),
                oprettelsesdato: created,
                oprettetAf: owner,
                opdateringsdato: created,
                opdateretAf: owner,
                kurator: 'Aarhus Stadsarkiv',
                tilgaengelighed: 'På magasin',
                ophavsretsstatus: kind === 'foto' ? 'Alle rettigheder forbeholdes' : 'I offentlig eje',
            },
            // Fotos uden digitaliseret fil vises som en grå boks.
            file: kind === 'foto' ? null : { type: 'pdf', name: `${name}.pdf`, text: docText(name, arkivskaber, year) },
        });
    }
    return jobs;
}

// De tre billeder i client/public/job-images.
function imageJobs(created, owner) {
    const common = {
        indholdstype: 'Billeder / Portræt',
        arkivskaber: 'Aarhus Stadsarkiv',
        oprettelsesdato: created,
        oprettetAf: owner,
        opdateringsdato: created,
        opdateretAf: owner,
        kurator: 'Aarhus Stadsarkiv',
        tilgaengelighed: 'På magasin',
        ophavsretsstatus: 'Alle rettigheder forbeholdes',
    };
    const jobs = [
        {
            name: 'Aarhus Teaters skuespillere på fortorvscafé',
            src: '/job-images/aarhus-teaters-skuespillere.jpg',
            fields: {
                overskrift: 'Aarhus Teaters skuespillere Alfred Cohn, Vilhelm Birch og Charles Scwanenflügel på fortorvscafé i Aarhus.',
                emne: 'Kultur og fritid / Teater, film, radio og tv',
                person: 'Alfred Cohn; Vilhelm Birch; Charles Scwanenflügel',
                organisation: 'Aarhus Teater',
                stedangivelse: 'Aarhus',
            },
        },
        {
            name: 'Siluet af distriktslæge Ernst Peter Weis',
            src: '/job-images/siluet-distriktslaege-weis.jpg',
            fields: {
                overskrift: 'Siluet af distriktslæge Ernst Peter Weis',
                emne: 'Samfund / Sundhedsvæsen',
                person: 'Ernst Peter Weis',
            },
        },
        {
            name: 'Skejby Kirkes døbefond 1965',
            src: '/job-images/skejby-kirkes-doebefont-1965.jpg',
            fields: {
                overskrift: 'Skejby Kirkes døbefond 1965',
                startdato: '1965',
                slutdato: '1965',
                indholdstype: 'Billeder / Afbildning af arkitektur og bygning',
                emne: 'Steder / Kirker',
                organisation: 'Skejby Kirke',
                stedangivelse: 'Skejby',
                genstand: 'Døbefont',
            },
        },
    ];
    return jobs.map((j, i) => ({
        id: i + 1,
        name: j.name,
        fields: { ...common, ...j.fields },
        file: { type: 'image', name: j.src.split('/').pop(), src: j.src },
    }));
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
    const regs = rows.map(([title, created, id, owner, jobs, locked, status, kind, group], i) => {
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
    regs.unshift({
        key: 'billeder',
        title: 'Billeder fra Aarhus Stadsarkiv',
        created: '2026-06-11',
        id: '91+00416',
        owner: 'CJK',
        locked: false,
        status: 'aktiv',
        group: null,
        jobs: imageJobs('2026-06-11', 'CJK'),
    });
    return regs;
}
