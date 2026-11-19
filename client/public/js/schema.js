// Felterne i registreringsskemaet – rækkefølge og obligatoriske felter følger
// "Registreringsmanual til SAM" (sam-guide), afsnittet "Registrering i SAM".
//
// size: 'small'  -> to felter ved siden af hinanden (korte, sammenhængende værdier)
// required       -> obligatorisk felt (rød kant)
// auto           -> udfyldes af systemet (grå, kan ikke redigeres)
// multiline      -> må indeholde linjeskift
// options        -> forslag i en rulleliste
// categories     -> kategori-rulleliste i to kolonner (image 8–10), se catdrop.js

// Rullelisterne følger søgefiltrene på https://www.aarhusarkivet.dk/search
// (kilde: aarhusstadsarkiv/maya, sites/aarhus/facets.py):
//   Indholdstype      = Materialetype
//   Emne              = Emnekategori
//   Tilgængelighed    = Tilgængelighed
//   Ophavsretsstatus  = Brug af materialer
//   Start-/slutdato   = Datering (år 1200 til i dag, se date.js)
// Kategorier med underkategorier vises som "Kategori" og "Kategori / Underkategori".

const tree = groups => groups.flatMap(([parent, children = []]) => [parent, ...children.map(c => `${parent} / ${c}`)]);

// Materialetype (rækkefølge som image 8: alfabetisk, "Andet materiale" sidst)
export const INDHOLDSTYPE_GRUPPER = [
    ['Billeder', ['Afbildning af arkitektur og bygning', 'Afbildning af kunst', 'Arkitekturtegning', 'By- og gadebilleder', 'Collage', 'Illustrationer', 'Landskabs- og naturbilleder', 'Luftfoto', 'Maleri', 'Plakat', 'Planche', 'Portræt', 'Postkort', 'Tekniske tegninger']],
    ['Elektronisk materiale', ['Hjemmesider', 'Software', 'Spil']],
    ['Forskrifter og vedtægter', ['Ejendomspapirer', 'Kontrakter', 'Love og cirkulærer', 'Regulativer', 'Retningslinier', 'Standarder og specifikationer', 'Vedtægter']],
    ['Kommunale sager og planer', ['Borgersager', 'Bygge- og ejendomssager', 'By- og lokalplaner', 'Byråds- og udvalgssager', 'Emnesager', 'Kommunalplaner', 'Personalesager', 'Vej og område, kulturmiljøsager']],
    ['Kortmateriale', ['Diagram', 'Matrikelkort', 'Tekniske kort', 'Topografiske kort', 'Økonomiske kort']],
    ['Manuskripter', ['Afhandlinger og disputatser', 'Eksamensopgaver', 'Erindringer og dagbøger', 'Forelæsningspapirer og -noter', 'Håndbøger og manualer', 'Korrespondance', 'Personlige papirer', 'Registranter', 'Taler', 'Tweets, online posts, blogs', 'Udklip og småtryk']],
    ['Medieproduktioner', ['Animation', 'Dokumentarer', 'Eksperimental videokunst', 'Fiktion og kortfilm', 'Magasin- og nyhedsprogrammer', 'Oplæsninger', 'Reportager']],
    ['Musik og lydoptagelser', ['Ikke-musikalsk lyd', 'Live-opførelser', 'Musikudgivelser', 'Noder', 'Sange og salmer']],
    ['Publikationer', ['Artikler og essays', 'Bibliografier', 'Detailkataloger, reklamer, propaganda', 'Faglitteratur', 'Fortegnelser', 'Kataloger og programmer for diverse', 'Nyhedsbreve og medlemsblade', 'Pjecer, pamfletter', 'Rapporter', 'Reference- og opslagsværker', 'Skønlitteratur, dramatik og poesi', 'Tidsskrifter og aviser']],
    ['Registre og protokoller', ['Andre registre og protokoller', 'Brandtaksationsprotokoller', 'Diverse fortegnelser', 'Dødsattester og -journaler', 'Folketællinger', 'Kirkebøger', 'Mødereferater og forhandlingsprotokoller', 'Realregistre', 'Skattemandtalslister', 'Skifteprotokoller']],
    ['Statistisk og økonomisk materiale', ['Database', 'Regnskaber og budgetmateriale', 'Spørgeskemaundersøgelser', 'Statistisk materiale', 'Statistisk undersøgelse', 'Tabelværk']],
    ['Andet materiale'],
];
export const INDHOLDSTYPER = tree(INDHOLDSTYPE_GRUPPER);

// Emnekategori
export const EMNE_GRUPPER = [
    ['Erhverv', ['Banker og Sparekasser', 'Detailhandel og service', 'Fagforeninger', 'Fiskeri og jagt', 'Håndværk og industri', 'Kooperation', 'Kost og logi', 'Land- og skovbrug', 'Turistvæsen']],
    ['Historiske perioder og temaer', ['Myter og sagn', 'Oldtid', 'Vikingetiden', 'Indtil 1536', '1536-1660', '1660-1814', 'Det 19. århundrede', 'Det 20. århundrede', 'Besættelsen', 'Det 21. århundrede']],
    ['Kultur og fritid', ['Arkitektur', 'Arrangementer og festtraditioner', 'Folkekultur og dagligdagsliv', 'Forlystelser, spil og idræt', 'Kulturinstitutioner', 'Kunst og litteratur', 'Mad og drikke', 'Musik', 'Skulpturer og offentlig kunst', 'Teater, film, radio og tv']],
    ['Natur', ['Kilder', 'Skove', 'Strand og bugt', 'Søer', 'Åer og bække']],
    ['Personer', ['Arkitekter og bygmestre', 'Embedsmænd', 'Erhvervsfolk', 'Gejstlige', 'Historiske personer', 'Journalister og pressefotografer', 'Kulturpersoner', 'Politikere', 'Undervisere og forskere']],
    ['Samfund', ['Beskæftigelse og arbejdsløshed', 'Bolig, byggeri og byplanlægning', 'Foreninger', 'Kommunal forvaltning', 'Kommunikation og medier', 'Lovgivning og jura', 'Militær', 'Penge og økonomi', 'Politi, brand og redning', 'Politik', 'Religion og kirke', 'Socialpolitik og velfærd', 'Sundhedsvæsen', 'Trafik og transport', 'Ud- og indvandring', 'Undervisning og uddannelse', 'Videnskab og forskning']],
    ['Steder', ['Byer og bydele', 'Ejendomme og bygningsværker', 'Gader og veje', 'Kirker', 'Parker og anlæg', 'Slotte og herregårde', 'Sogne', 'Torve og pladser']],
    ['Andet'],
];
export const EMNER = tree(EMNE_GRUPPER);

// Tilgængelighed
export const TILGAENGELIGHED = ['På magasin', 'Kan ses på læsesalen', 'Kan ses online'];

// Brug af materialer
export const OPHAVSRETSSTATUS = ['I offentlig eje', 'CC Navngivelse', 'CC Navngivelse-IkkeKommerciel', 'Alle rettigheder forbeholdes'];

/** Værdier fra de tidligere lister -> nærmeste værdi i de nye (bruges på gemte data). */
export const OLD_VALUES = {
    indholdstype: {
        'Billeder / Fotografier': 'Billeder / By- og gadebilleder',
        'Billeder / Negativer': 'Billeder / By- og gadebilleder',
        'Protokoller og registre / Mødereferater': 'Registre og protokoller / Mødereferater og forhandlingsprotokoller',
        'Protokoller og registre / Medlemsregistre': 'Registre og protokoller / Diverse fortegnelser',
        'Statistisk og økonomisk materiale / Regnskaber': 'Statistisk og økonomisk materiale / Regnskaber og budgetmateriale',
        'Korrespondance / Breve': 'Manuskripter / Korrespondance',
        'Kort og tegninger / Bygningstegninger': 'Billeder / Arkitekturtegning',
        'Kommunale sager / Emnesager': 'Kommunale sager og planer / Emnesager',
        'Publikationer / Tryksager': 'Publikationer / Pjecer, pamfletter',
    },
    emne: {
        Dagligliv: 'Kultur og fritid / Folkekultur og dagligdagsliv',
        Beskæftigelse: 'Samfund / Beskæftigelse og arbejdsløshed',
        Fagforeninger: 'Erhverv / Fagforeninger',
        Byudvikling: 'Samfund / Bolig, byggeri og byplanlægning',
        'Bygninger og arkitektur': 'Kultur og fritid / Arkitektur',
        Foreningsliv: 'Samfund / Foreninger',
        'Erhverv og handel': 'Erhverv / Detailhandel og service',
    },
    tilgaengelighed: {
        'Kun på læsesal': 'Kan ses på læsesalen',
        'Tilgængelig online': 'Kan ses online',
        'Under proces': 'På magasin',
    },
    ophavsretsstatus: {
        'CC BY: navngivelse': 'CC Navngivelse',
        'CC BY-NC: navngivelse-IkkeKommerciel': 'CC Navngivelse-IkkeKommerciel',
        'Alle rettigheder forbeholdes. Aftale mangler': 'Alle rettigheder forbeholdes',
        'Alle rettigheder forbeholdes. Ifølge aftale': 'Alle rettigheder forbeholdes',
        'Alle rettigheder forbeholdes. Ikke undersøgt': 'Alle rettigheder forbeholdes',
        'Alle rettigheder forbeholdes. Uafklaret': 'Alle rettigheder forbeholdes',
        'I offentlig eje. Ikke ophavsretsværdigt': 'I offentlig eje',
        'I offentlig eje. Copyright udløbet': 'I offentlig eje',
    },
};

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
            { key: 'indholdstype', label: 'Indholdstype', required: true, options: INDHOLDSTYPER, categories: INDHOLDSTYPE_GRUPPER },
            { key: 'arkivskaber', label: 'Arkivskaber', required: true },
            { key: 'kreativSkaber', label: 'Kreativ skaber' },
            { key: 'overskrift', label: 'Overskrift' },
            { key: 'vaerktitel', label: 'Værktitel' },
            { key: 'abstrakt', label: 'Abstrakt', multiline: true },
            { key: 'beskrivelsesnoter', label: 'Beskrivelsesnoter', multiline: true },
            { key: 'startdato', label: 'Startdato', required: true, size: 'small', date: 'from' },
            { key: 'slutdato', label: 'Slutdato', required: true, size: 'small', date: 'to' },
            { key: 'emne', label: 'Emne', required: true, options: EMNER, categories: EMNE_GRUPPER },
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
            { key: 'tilgaengelighed', label: 'Tilgængelighed', required: true, options: TILGAENGELIGHED, categories: TILGAENGELIGHED.map(x => [x]) },
            { key: 'ophavsretsstatus', label: 'Ophavsretsstatus', required: true, options: OPHAVSRETSSTATUS, categories: OPHAVSRETSSTATUS.map(x => [x]) },
            { key: 'aftalestatus', label: 'Aftalestatus', required: true, options: AFTALESTATUS },
            { key: 'juridiskeBegraensninger', label: 'Juridiske begrænsninger', required: true, options: JURIDISKE },
            { key: 'rettighedsnoter', label: 'Rettighedsnoter', multiline: true },
        ],
    },
];

export const ALL_FIELDS = SECTIONS.flatMap(s => s.fields);
