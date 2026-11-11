// Felterne i registreringsskemaet – rækkefølge og obligatoriske felter følger
// "Registreringsmanual til SAM" (sam-guide), afsnittet "Registrering i SAM".
//
// size: 'small'  -> to felter ved siden af hinanden (korte, sammenhængende værdier)
// required       -> obligatorisk felt (rød kant)
// auto           -> udfyldes af systemet (grå, kan ikke redigeres)
// multiline      -> må indeholde linjeskift
// options        -> forslag i en rulleliste

export const INDHOLDSTYPER = [
    'Billeder / Fotografier',
    'Billeder / Negativer',
    'Billeder / Postkort',
    'Protokoller og registre / Mødereferater',
    'Protokoller og registre / Medlemsregistre',
    'Statistisk og økonomisk materiale / Regnskaber',
    'Forskrifter og vedtægter / Vedtægter',
    'Korrespondance / Breve',
    'Kort og tegninger / Bygningstegninger',
    'Kommunale sager / Emnesager',
    'Publikationer / Tryksager',
];

export const EMNER = [
    'Dagligliv',
    'Beskæftigelse',
    'Fagforeninger',
    'Byudvikling',
    'Bygninger og arkitektur',
    'Foreningsliv',
    'Erhverv og handel',
    'Kultur og fritid',
];

export const TILGAENGELIGHED = ['På magasin', 'Kun på læsesal', 'Tilgængelig online', 'Under proces'];

export const OPHAVSRETSSTATUS = [
    'CC BY: navngivelse',
    'CC BY-NC: navngivelse-IkkeKommerciel',
    'Alle rettigheder forbeholdes. Aftale mangler',
    'Alle rettigheder forbeholdes. Ifølge aftale',
    'Alle rettigheder forbeholdes. Ikke undersøgt',
    'Alle rettigheder forbeholdes. Uafklaret',
    'I offentlig eje. Ikke ophavsretsværdigt',
    'I offentlig eje. Copyright udløbet',
];

export const AFTALESTATUS = ['Må vises online', 'Må kun vises på læsesal', 'Må ikke vises', 'Ikke afklaret'];

export const JURIDISKE = ['Ingen begrænsninger', 'Personfølsomt – adgang mod dispensation i 75 år', 'Ikke vurderet'];

export const SECTIONS = [
    {
        id: 'beskrivelse',
        title: 'Beskrivelse',
        fields: [
            { key: 'samling', label: 'Samling' },
            { key: 'serie', label: 'Serie' },
            { key: 'samlingstag', label: 'Samlingstag' },
            { key: 'indholdstype', label: 'Indholdstype', required: true, options: INDHOLDSTYPER },
            { key: 'arkivskaber', label: 'Arkivskaber', required: true },
            { key: 'kreativSkaber', label: 'Kreativ skaber' },
            { key: 'overskrift', label: 'Overskrift' },
            { key: 'vaerktitel', label: 'Værktitel' },
            { key: 'abstrakt', label: 'Abstrakt', multiline: true },
            { key: 'beskrivelsesnoter', label: 'Beskrivelsesnoter', multiline: true },
            { key: 'startdato', label: 'Startdato', required: true, size: 'small', placeholder: 'ÅÅÅÅ-MM-DD' },
            { key: 'slutdato', label: 'Slutdato', required: true, size: 'small', placeholder: 'ÅÅÅÅ-MM-DD' },
            { key: 'emne', label: 'Emne', required: true, options: EMNER },
            { key: 'beskrivelsesdata', label: 'Beskrivelsesdata', multiline: true },
        ],
    },
    {
        id: 'omhandler',
        title: 'Omhandler',
        fields: [
            { key: 'person', label: 'Person' },
            { key: 'organisation', label: 'Organisation' },
            { key: 'stedangivelse', label: 'Stedangivelse' },
            { key: 'begivenhed', label: 'Begivenhed' },
            { key: 'genstand', label: 'Genstand' },
        ],
    },
    {
        id: 'administration',
        title: 'Administration',
        fields: [
            { key: 'oprettelsesdato', label: 'Oprettelsesdato', size: 'small', auto: true },
            { key: 'oprettetAf', label: 'Oprettet af', size: 'small', auto: true },
            { key: 'opdateringsdato', label: 'Opdateringsdato', size: 'small', auto: true },
            { key: 'opdateretAf', label: 'Opdateret af', size: 'small', auto: true },
            { key: 'kurator', label: 'Kurator' },
            { key: 'originalIdentifikation', label: 'Original identifikation' },
            { key: 'administrativtTag', label: 'Administrativt tag' },
            { key: 'administrativeNoter', label: 'Administrative noter', multiline: true },
            { key: 'administrativeData', label: 'Administrative data', multiline: true },
            { key: 'persondata', label: 'Persondata', multiline: true },
        ],
    },
    {
        id: 'rettigheder',
        title: 'Rettigheder',
        fields: [
            { key: 'tilgaengelighed', label: 'Tilgængelighed', required: true, options: TILGAENGELIGHED },
            { key: 'ophavsretsstatus', label: 'Ophavsretsstatus', required: true, options: OPHAVSRETSSTATUS },
            { key: 'aftalestatus', label: 'Aftalestatus', required: true, options: AFTALESTATUS },
            { key: 'juridiskeBegraensninger', label: 'Juridiske begrænsninger', required: true, options: JURIDISKE },
            { key: 'rettighedsnoter', label: 'Rettighedsnoter', multiline: true },
        ],
    },
];

export const ALL_FIELDS = SECTIONS.flatMap(s => s.fields);
