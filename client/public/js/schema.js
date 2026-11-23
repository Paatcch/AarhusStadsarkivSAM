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

// Kort beskrivelse af hvert felt (tooltip når musen holdes over feltet i 2 sekunder)
const HELP = {
    samling: 'Den samling materialet indgår i, fx en billedsamling. Vælg en eksisterende samling.',
    serie: 'Serien inden for samlingen, som materialet hører til.',
    samlingstag: 'Kort mærke, der samler materiale fra samlingen, så det kan findes sammen.',
    indholdstype: 'Hvilken type materiale det er, fx billeder, manuskripter eller kort.',
    arkivskaber: 'Personen eller organisationen, der har skabt eller samlet arkivet.',
    kreativSkaber: 'Den der har skabt selve værket, fx fotografen, tegneren eller forfatteren.',
    overskrift: 'Kort titel, der beskriver hvad materialet er eller viser.',
    vaerktitel: 'Værkets egen titel, hvis det har en (fx bogens, plakatens eller filmens titel).',
    abstrakt: 'Kort resumé af materialets indhold.',
    beskrivelsesnoter: 'Supplerende oplysninger om materialet, som ikke passer i de andre felter.',
    startdato: 'Den tidligste dato materialet dækker. Skriv ÅÅÅÅ-MM-DD, ÅÅÅÅ-MM eller kun år.',
    slutdato: 'Den seneste dato materialet dækker. Må ikke ligge før startdatoen eller efter i dag.',
    emne: 'Et eller flere emner materialet handler om. Tryk på + for at tilføje et emne.',
    beskrivelsesdata: 'Strukturerede oplysninger om materialet, fx mål, omfang eller teknik.',
    person: 'Personer materialet handler om eller viser. Tryk på + for at tilføje en person.',
    organisation: 'Organisationer materialet handler om. Tryk på + for at tilføje en organisation.',
    stedangivelse: 'Steder materialet handler om eller viser, fx byer, bydele eller gader.',
    begivenhed: 'Begivenheder materialet handler om, fx festuger, indvielser eller jubilæer.',
    genstand: 'Genstande der er afbildet eller omtalt i materialet.',
    oprettelsesdato: 'Datoen registreringen blev oprettet. Udfyldes af systemet.',
    oprettetAf: 'Hvem der oprettede registreringen. Udfyldes af systemet.',
    opdateringsdato: 'Datoen registreringen sidst blev gemt. Udfyldes af systemet.',
    opdateretAf: 'Hvem der sidst gemte registreringen. Udfyldes af systemet.',
    kurator: 'Den medarbejder eller institution, der har ansvaret for materialet.',
    originalIdentifikation: 'Materialets oprindelige nummer eller signatur, fx fra afleveringslisten.',
    administrativtTag: 'Internt mærke til arbejdsgange og søgninger. Vises ikke offentligt.',
    administrativeNoter: 'Interne noter om registreringen. Vises ikke offentligt.',
    administrativeData: 'Interne strukturerede oplysninger, fx om digitalisering eller kassation.',
    persondata: 'Oplysninger om personfølsomme data i materialet.',
    tilgaengelighed: 'Hvor materialet kan ses: på magasin, på læsesalen eller online.',
    ophavsretsstatus: 'Hvordan materialet må bruges (brug af materiale).',
    aftalestatus: 'Om aftalen med giveren tillader visning online eller kun på læsesalen.',
    juridiskeBegraensninger: 'Juridiske begrænsninger for adgangen, fx personfølsomme oplysninger.',
    rettighedsnoter: 'Supplerende oplysninger om rettigheder og aftaler.',
};

// entity: felter med en globus i SAM-manualen – værdien vælges blandt entiteterne
// multi:  flere indtastninger i ét felt, hver i sin egen grå boks (image 11)
export const SECTIONS = [
    {
        id: 'beskrivelse',
        title: 'Beskrivelse',
        fields: [
            { key: 'samling', label: 'Samling', entity: ['Samling'] },
            { key: 'serie', label: 'Serie' },
            { key: 'samlingstag', label: 'Samlingstag' },
            { key: 'indholdstype', label: 'Indholdstype', required: true, options: INDHOLDSTYPER, categories: INDHOLDSTYPE_GRUPPER },
            { key: 'arkivskaber', label: 'Arkivskaber', required: true, entity: ['Organisation', 'Person'] },
            { key: 'kreativSkaber', label: 'Kreativ skaber', entity: ['Person', 'Organisation'] },
            { key: 'overskrift', label: 'Overskrift' },
            { key: 'vaerktitel', label: 'Værktitel' },
            { key: 'abstrakt', label: 'Abstrakt', multiline: true },
            { key: 'beskrivelsesnoter', label: 'Beskrivelsesnoter', multiline: true },
            { key: 'startdato', label: 'Startdato', required: true, size: 'small', date: 'from' },
            { key: 'slutdato', label: 'Slutdato', required: true, size: 'small', date: 'to' },
            { key: 'emne', label: 'Emne', required: true, options: EMNER, categories: EMNE_GRUPPER, multi: true },
            { key: 'beskrivelsesdata', label: 'Beskrivelsesdata', multiline: true },
        ],
    },
    {
        id: 'omhandler',
        title: 'Omhandler',
        fields: [
            { key: 'person', label: 'Person', entity: ['Person'], multi: true },
            { key: 'organisation', label: 'Organisation', entity: ['Organisation'], multi: true },
            { key: 'stedangivelse', label: 'Stedangivelse', entity: ['Stedsangivelse'], multi: true },
            { key: 'begivenhed', label: 'Begivenhed', entity: ['Begivenhed'], multi: true },
            { key: 'genstand', label: 'Genstand', entity: ['Genstand'], multi: true },
        ],
    },
    // Rettigheder står før Administration (administration nederst)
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
];

// Eksempler til "Forklar" (de tre prikker på et felt)
const EXAMPLE = {
    samling: 'Stadsingeniørens Billedsamling',
    serie: 'Fotografier 1950–1959',
    samlingstag: 'havnen-1960',
    indholdstype: 'Billeder / Portræt',
    arkivskaber: 'Aarhus Stadsarkiv',
    kreativSkaber: 'Hans Peter Hansen (fotograf)',
    overskrift: 'Udsigt over Aarhus Havn set fra Kalkværksvej',
    vaerktitel: 'Aarhus i 100 år',
    abstrakt: 'Billedet viser havnen med kraner og skibe en sommerdag i 1965.',
    beskrivelsesnoter: 'Billedet er beskåret i venstre side.',
    startdato: '1965-06-01',
    slutdato: '1965-08-31',
    emne: 'Erhverv / Fiskeri og jagt; Steder / Gader og veje',
    beskrivelsesdata: 'Format: 18 × 24 cm, sort-hvid',
    person: 'Ernst Peter Weis; Alfred Cohn',
    organisation: 'Aarhus Teater',
    stedangivelse: 'Aarhus; Frederiksbjerg',
    begivenhed: 'Indvielse af Ringgaden',
    genstand: 'Døbefont',
    oprettelsesdato: '2026-06-11',
    oprettetAf: 'CJK',
    opdateringsdato: '2026-06-12',
    opdateretAf: 'CJK',
    kurator: 'Aarhus Stadsarkiv',
    originalIdentifikation: 'A-1234, læg 5',
    administrativtTag: 'digitaliseret-2026',
    administrativeNoter: 'Afventer svar fra giver om ophavsret.',
    administrativeData: 'Scannet i 600 dpi, TIFF',
    persondata: 'Indeholder navne på nulevende personer.',
    tilgaengelighed: 'Kan ses online',
    ophavsretsstatus: 'CC Navngivelse',
    aftalestatus: 'Må vises online',
    juridiskeBegraensninger: 'Ingen begrænsninger',
    rettighedsnoter: 'Aftale med giver underskrevet 2026-03-02.',
};

for (const s of SECTIONS)
    for (const f of s.fields) {
        f.help = HELP[f.key] || '';
        f.example = EXAMPLE[f.key] || '';
    }

export const ALL_FIELDS = SECTIONS.flatMap(s => s.fields);
