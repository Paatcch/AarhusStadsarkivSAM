# Aktuelle Jobs-page

Reference Image 1, Image 2, Image 3, and Image 4 when designing this. Images are found in the folder “Design Images”

This is the front page of the program.
The page shows current registrations-jobs, which contain registration-schemes
This page should have three tabs that display the following:

- all current registrations-jobs owned by the user. This is what is shown by default. This tab should be called “Mine Registreringsjobs”
- all registrations-jobs (registration-jobs owned by other users and the user self). This tab should be called “Alle registeringsjobs”
- all registrations that are finished and awaiting proofreading. This tab should be called “Korrektur”

Registration-jobs are displayed in the following format:
Title \| Date of creation \| ID \| Owner \| “antal registeringer” \| Locked-status
This format is also used in the header above the registrations
The registrations are displayed in a table-like format, as shown in the images

When double-clicking a registration-job, the job is opened, and the user is taken to the Registrerings-skema page.

- Locks: when a job is locked it is only the owner of the job who can open it and everyone else can not open it.

## Grouping registrations

Multiple registration-jobs can be grouped together if they are related, this functionality is shown in Image 4\. The jobs share a common title, and are numbered starting at 1\. In this case, only the common title of the jobs is displayed, and users must click an arrow to the left of the title to expand the registrations.

## Filtering, sorting and searching

### Sorting

When hovering the cursor over a field of the header, it should change to a more intense, but still opaque blue hue.
When clicking a field in the header, this field’s background becomes a solid blue hue (as seen in image 1), and all fields are sorted by the parameter in the field, for example:

- Sorting lexicographically when clicking title or ID
- Numerical sorting when clicking ID or \# of jobs

### Filtering

The user should be able to apply the following filters to the list of current jobs:

- Owner – user should be able to type in the initials of the specific owner(s) they are looking for jobs from

These filters are selected using a dropdown menu next to the search-bar

### Searching

The user should be able to search through registration jobs using the search bar as shown in the images.
This search looks at both titles of registrations/jobs, as well as text in fields of registration-schemes within the jobs.
Jobs containing the text that the user types should be displayed in the list of registrations.

## User tab

According to image 1 in the top right corner there is a user button showing the id of the current user. If the mouse hover over this the color should change to a lighter blue to indicate that it is clickable.
When clicked the design should adhere to image 2 displaying the box showing the name of the user, the ID and two buttons. It should be at the very right most of the screen without going beyond the screen.

- Name: for now just a dummy data Name “Christian Jensen Kallensen”
- ID: ID is always the first letter of each Name the user has. for example, for Christian Jensen Kallesen the ID would be CJK.
- button 1 is the settings button. When the user hovers over it should give it a darker hue (same as for the header)
- button 2 is the log out button, should also not have any functionality other than a hover like button 1 and that the text should turn white as well when hover

### Settings

The settings tab should have features like:

- View your name. however not able to change unless your admin
- edit templates: Templates are the order of the ‘registreringsskema’ so you should be able to change the order of the fields and the navigation titles and order. you should also be able to hide and unhide fields that are not required. the user should also be able to save different templates.

## Registrerings sedler

Under menuen registrerings sedler skal der være en drop down menu. I menuen skal der være "genåbn registreringsseddel" og “opret registreringsseddel"

### Genåbn registreringsseddel

Skal åbne en pop up hvor man kan man kan indtaste et job id som allerede er færdiggjort og har passeret korrektur

### Opret registreringsseddel

En side hvor man kan indtaste basale informationer om registrering sedlen for info følg sam-guide. Efter at opfylde basale information skal man kunne trykke opret og så ville den dukke op i alle registreringer.

# Registreringsskema-page

Designet over siden kan ses i mappen “design-images” på “image 5”. I den vestre side (ca. ⅔) er registreringsskemaet (også kaldt skema). Her indsætter brugeren værdierne i de forskellige felter en registrering består af. Til højre øverst er "Registreringer", også kaldet registreringsvinduet, som er en liste med de forskellige registreringer, som hver har et skema tilknyttet. Til højre nederst, er der forskellige tools (Navigation, Værktøj, Noter, Opret entitet og en burger menu(til at udvide, så man kan se flere muligheder)).
Generelt kan man scrolle igennem de forskellige dele, enten ved at bruge musehjulet eller at holde nede på scrollbarens handle og trække den op eller ned.
Scrollbaren skal have samme design som i image 5 og image 6 i stedet for den standard scrollbar.

**Registrerings Vindue:**

- Registering nr. 12 er blevet trykket på og derfor er det dens skema man ser i venstre del af vinduet
- Hver registrering har et navn (til venstre) og et id (højre). Man skal kunne ændre navnet ved at dobbeltklikke på navnet. ID skal være unikt og stigende.
- Når musen hover over en af registreringerne bliver den formateret på samme måde som nr 12 (blå). Når musen ikke længere hover over den bliver den hvid igen, som de andre.
- I søgefeltet kan man fritekstsøge efter navnet (eksempel navn på registrering) eller ID’et.
- Der kan være valgt flere registeringsjob på samme tid. Denne funktion fungerer ved at når man bare trykker, vælger man kun en ad gangen. Hvis man så holder ctrl nede, kan man vælge flere på samme tid. Har man markeret et job og man så holder shift nede mens man trykker på et job længere nede, markeres alle jobs mellem de to jobs.
- Hvis flere registeringer er valgt, er ét skema synligt til venstre. Hvis et felt er ens i alle registreringer som er valgt (f.eks. hvis startdatoerne er ens) skal denne værdi blive stående i feltet. Hvis de er forskellige, skal der stå “forskellig …” i feltet denne tekst skal have en meget lysegrå tekst farve uden at være for ulæselig.
- Venstreklik på overskriften (Registreringer) og der kommer en mulighed op med at “marker alle jobs” og fjern markering fra alle jobs (denne mulighed skal kun være tilgængelig hvis der er mindst 1 markeret ellers skal den bare være makeret grå). Når man holder musen hen over skal den blive mere intens og når den er mere intens, skal den farve ikke ramme venstre side af registrerings job menuen.
- Man skal kunne tage fat i dette vindue til venstre og så kunne trække den til venstre/højre for at kunne få den til at fylde mindre eller mere på siden. Dette skal også påvirke Tools menuen. Så når jeg trækker, bliver begge ting lige store.
- Jeg skal kunne rykke rundt på de forskellige registreringers placering i listen. Dette skal ikke ændre på registreringens ID (Eksempel: når jeg rykker registrering 9 øverst, vil rækkefølgen være 9, 1, 2, …)
- Når vinduet bliver helt småt, så alle menuer står oven i hinanden, så skal jeg kunne rykke registreringsvinduet op og ned for så jeg kan kontrollere hvor meget den fylder. Dette skal foregå dynamisk med tool menu så hvis tools menuen fx fylder 5% inden man trækker, skal den efter også fylde 5% af den nye størrelse. Til sidst skal man (når vinduet er denne størrelse) ikke kunne manipulere denne menu og tools menuen fra side til side.
- Oppe ved siden af headeren i denne menu skal der være et plus som kan trykkes til at tilføje et nyt registreringsskema. Trykkes denne knap tilføjes et nyt skema som man først skal navngive, hvortil skemaet så kommer op.
- man skal kunne højreklikke hvert registreringsskema hvortil mulighederne “slet registrering" og "dupliker registrering" skal komme op. (dette skal også virke hvis man har markeret flere)
  - Dupliker registrering: Denne funktionalitet duplikerer alt i den valgte registrering og opretter en ny registrering med den duplikerede data.
  - slet registrering: denne funktionalitet skal slette den valgte registrering.

**Split screen:**

- Split screen er noget som kun kommer hvis jeg trækker en registrering fra registeringsvinduet over til der hvor skemaet er placeret. Det som så sker er at det eksisterende skema bliver halveret og der åbnes et nyt skema med den registrering som jeg trak over. Dermed laves split screen. Der kan maks laves split screen mellem 2 skemaer.
- Selve registreringsvinduet og tool menu skal forblive som det plejer.
- Når jeg klikker på en af de to skemaer, skal der være en tynd mørkeblå kant for at signalere at det er den jeg arbejder på. Dette betyder også at alt funktionalitet med tools menuen og registreringsvinduet nu kun gælder for dette skema.
- man skal kunne dynamisk ændre hvilken en af skemaerne der fylder mest ved at hive i midten af dem.
- hvis der er to skemaer skal begge skemaer have et lille kryds i højre øverste hjørne. den skal ikke have en ring omkring og når man holder cursoren hen over skal krydset selv blive mørkeblå. Hvis det klikkes skal der gåes tilbage til kun at have det skema på skærmen som ikke blev lukket Der skal også være noget luft mellem krydset og filvisiningerne. Hvis der kun er et skema, skal der ikke være et kryds i hjørnet.
- lukkes et skema gemmes ændringerne som hvis man skrev i et skema og klikkede på en ny registrering.

**Tools menu:**

- På billede 5 er Navigation valgt og den er derfor mørkeblå. Hvis en af de andre tools bliver valgt, skal den blive blå og resten være hvide.
- Hvis man går ind på en af de andre tools, er indholdet blankt, men tool-titlen skal stadig blive blå (valgt).
- Tools menuen skal kunne trækkes op eller ned, så den fylder mindre eller mere.
- Forneden er der de tabs vi har med deres funktionalitet (hvis blank efterlad uden funktionalitet)
- Navigation tab:
  - Her kan brugeren trykke på titlerne (Beskrivelse, Omhandler, Administration, Rettigheder), og så hopper registreringsskemaet hen til det afsnit.
- Notes tab:
  - Her skal du kunne skrive noter til registreringer.
  - Hvis jeg klikker på en registrering skrives noten til den registrering specifikt
  - Hvis jeg markerer flere registreringer, kan jeg lave en fælles note. Denne note vil blive tilføjet til alle de individuelle registreringer sammen med informationen om at de er i gruppe med de andre filer.
  - Noter slettes ved at slette teksten.
  - Hvis man klikker på en gruppe, markeres de registreringer fra gruppen og slettes noten, mens alle registreringer i gruppen er markeret, slettes den hos alle.
  - Slettes en gruppe note, mens en enkelt registrering i gruppen er markeret, slettes noten kun i den registrering.
  - man skal kunne skrive i bold, italic og underline. Dette skal også være muligt med de kendte short cuts
  - man skal kunne lave bullet-points med “- “ ligesom markdown.
  - Når man klikker på boksen, skal musemarkøren være længst til venstre når kassen er tom.
  - Når man skal skrive med bold, italic, underline skal man kunne bruge et shortcut og ikonet skal indikere at den er aktiveret / deaktiveret
  - Man kan også tilføje noter til specifikke felter i skemaet. Hvis man trykker på de tre prikker på et felt og vælger “Tilføj Note”, skal man dirigeres over i “Noter” vinduet, hvor man kan begynde at skrive noten med det samme.
  - Hvis der er en note til et specifikt felt, tilføjes et rødt clips ikon ligesom på image 7 under design-images. SVG filen til dette ikon er under “Icons” mappen og hedder “clip\_icon\_half”
  - Hvis der er flere noter tilknyttet det samme felt, sidder flere clips ikoner fast på feltet. Dette kan også ses på image 7\.
  - Hvis man trykker på et clip ikon som sidder fast på et felt, skal “noter” åbne op og vinduet rullet ned til den tilknyttede note, så den kan ses.
  - I registeringsvinduet skal der vises én (uanset om der er flere noter tilknyttet det skema) clips ikon (SVG filen hedder clip\_icon\_whole) på højre side, som vist på image 7\.
- Værktøj tab:
  - Add a tool that unhides all the hidden fields if the user had any hidden in the template they are using the tool. should be a simple eye icon and a eye icon with a line over when they are hidden.
  - Add a tool that does the following: when you press it, it enables copying so you press the fields in the schema you want to copy. the selected fields are marked with a blue line around. then you also select the schemas in the registreringsvindue then press the tool again to paste the selected fields in the selected schemas.
    - The copy feature is also available if the user presses and holds ctrl and then select fields then releases ctrl and select the schemas and press ctrl \+ v to copy the selected fields in the selected schemas
- Opret entitet tab:
  - Denne tab skal have en drop down menu der vælger hvilket punkt der skal oprettes entitet fx. person, organisation, stedangivelse. mm (tjek sam-guide for hvilke felter der har disse entiteter). Så skal der være et tekstfelt hvor du kan skrive i navnet på den nye entitet. hvorefter man klikker på en knap “opret entitet” med en lille checkmark der siger den var oprettet succesfull.
- Grupper tab:
- Hjælp tab:

### Fejlhåndtering

Some actions are not allowed and should be handled in different ways

- in fields relating to dates, only numbers should be allowed, no letters. This is handled by only allowing the user to write numbers, trying to input a letter or special character has no effect
- in the start- and slut dato fields, the start date should always be before the ending date. if the user does this, a pop-up is displayed with the message : “Startdato skal være før slutdato”. A warning-icon, found in the folder /icons/

**Vindue baseret gui**
Tilføj en funktionsknap oppe i top bjælken hvor gem, tilbage, undo osv. er placeret. Denne knap skal være en knap der kan sættes på lås eller vindue. Når man hover over skal det sige enten “åben vindue baseret gui” eller “lås vindue baseret gui”. Trykkes knappen skifter den fra lås og grå til vindue og mørke blå.

- Denne funktionalitet skal kun fungere hvis knappen er blevet aktiveret.
- Hvis aktiv:
  - man skal ikke længere kunne lave split screen
  - hver menu (Skemaet, Registerings-vinduet og tools menu) skal blive et separat vindue man skal kunne rykke rundt på.
  - Top baren som indeholder gem, tilbage, undo osv. skal forblive som den er.
  - Det vindue som man trykker på får en mørkeblå kant for at indikerer at det er det vindue man arbejder i.
  - Man skal kunne trække registreringsskemaer ud fra registrerings vinduet som så bliver til deres egne små vinduer.
  - Man skal kunne lukke de enkelte skemaer igen med et kryds i øverste hjørne (dette skal se ud som ved split screen)
  - Man skal ikke have mulighed for at lukke Tools menu eller registrerings vindue
  - Slås vindues baseret gui fra, sker følgende.
    - Alle ændringer gemmes på de åbne skemaer.
    - Det sidst ændrede skema bliver hoved skemaet som er valgt.
    - Alle menuer finder deres oprindelige plads igen.
    - split screen bliver igen en mulig funktionalitet.

- Gøres skærmen for lille skal indstillingerne sættes til hvis vindues baseret gui var slået fra.

**Header:**
Den hvide header under den blå (som altid er tilstede), skal altid være synlig inde på registeringsskemasiden.

- At trykke på det 1\. ikon (længst til venstre) lukker registreringsskema siden og åbner “Aktuelle Jobs” siden. Hvis skemaet ikke er gemt kommer et pop-up op (i samme designstil som resten af billederne i DesignImages), som spørger brugeren om de vil gemme. (den skal inkludere en knap “se detaljer” som viser hvilke registrerings job og felter bliver ændret. hvad det var før og hvad det er efter)
- At trykke på det 2\. ikon gemmer registreringen og alle dens tilhørende skemaer.
- At trykke på det 3\. ikon gør ikke noget
- Det 4\. ikon med et forstørrelsesglas og teksten “Find fejl” skal ikke bruges
- At trykke på det 5\. ikon laver en undo på det nuværende registreringsskema i felterne (ctrl \+ z) skal være shore cuttet for at undo
- at trykke på det 6\. ikon er en redo knap der dukker op hvis du har trykket undo (ctrl \+ y) skal være shortcut for redo

Menu for registrerings job

- Der skal være 1 undo og redo knap mere i headeren over registrerings job listen den skal ligne op med registrerignsjob menuen og adskilt fra de andre med en streg denne menu skal også være hvid baggrund som resten af headeren. den skal undo rækkefølge ændringer brugeren har lavet i registrerings job listen. redo knappen her skal altid være synlig men indikere at den ikke kan bruges hvis der ikke er noget at redo.
- tilføj en sorter knap det skal give mulighed for at sortere registrerings job efter:
  - navn stigende
  - navn faldene
  - id stigende
  - id faldene
  - sidst ændret
  - sidst åbne
  - Efter felt (her kan du vælge at sortere efter registrerings skema felt så alle med det samme felt eller forskellige felter. der skal også kunne vælge flere felter på samme tid så hvis den har det ene eller det andet it feltet. Fallback på id).

**Registreringsskema (også bare kaldt skema):**

- Se SAM manualen (som kan findes i mappen samGuide) for hvilke felter der skal være i skemaet, i hvilken rækkefølge og hvilke der er obligatoriske
- Her kan brugeren indtaste værdier i felterne.
- Alle felter skal have 3 prikker i højre side af feltet der åbner en menu
  - En knap til at tilføj note til felt som åbner note menuen i tools menuen hvorefter der kan skrives
- Hvis feltet er obligatorisk er kanten rød
- Når der er skrevet i et obligatorisk felt, skal kanten blive den samme grå som de “ikke-obligatoriske”.
- Skemaet er opdelt i afsnit (Beskrivelse, Omhandler, Administration, Rettigheder), som visuelt er opdelt med et fade, som vises over afsnitsoverskriften “Omhandler”.
- I toppen er en sticky header med en oversigt over det valgte skema. Den har registreringens navn og ID, samt et preview af billedet, hvis registreringen omhandler billeder (den kan vises som en grå boks for nu). Den er sticky så den bliver i toppen af skemaet selvom brugeren scroller. Hvis de trykker på den lille pil, foldes den op, hvilket kan ses på image 6\.
- Der er to størrelser på felter; stor som står på en linje for sig, og lille hvor to står ved siden af hinanden. Hvis de står ved siden af hinanden, skal de have en naturlig sammenhæng og have små værdier (f.eks. start og slut dato) ellers skal feltet være stort.
- Hvis man skriver i et felt og der er mere tekst end det er bredt skal feltet udvides vertikal så al tekst passer i feltet (ligesom i Titel 5 på image 5\)
- Der skal tilføjes en dansk stavekontrol som for nu kun tjekker om ordene er stavet forkert efter man har skrevet ordet færdig og trykket mellemrum, og hvis de er tilføjer en rød squickly line nedenunder. Hvis man venstreklikker over ordet skal man kunne se nogle forslag på korrekt stavemåde inklusiv en knap til ignorer som skal ignorere alle de samme ord på kun den registrering og for den bruger og en knap til tilføj til personlig ordbog som skal ignorere den i alle job registreringer og på tværs af jobs for den bruger (tilføj til ordbog knappen skal ikke have funktionalitet lige nu)
- De menuer der har en drop down menu skal ikke bruge den indbyggede browser dropdown, men derimod en dropdown som vist i image 8 der skal ikke være en pil der viser det er en drop down da dropdown åbner automatisk når man klikker i feltet. Dette er kun relevant for felterne indholdstype, emne, tilgængelighed og brug af materiale.
  - Når man trykker på feltet, skal drop down menuen vises. Den indeholder alle overkategorier tilhørende det felt. I image 8 er der vist for “Indholdstype”.
  - Man kan vælge en kategori ved at trykke på det med musen eller bevæge sig igennem menuen med tab og vælge med enter. Man kan også vælge det ved at begynde at skrive i feltet, og så kommer forslag frem. F.eks. hvis man skriver “Man” bliver “Manuskripter” markeret, og man kan trykke enter for at vælge det.
  - Når man vælger et felt, kommer menuen automatisk frem.
  - Menuen skal forsvinde når man scroller og tekstfeltet ikke er synlig mere, og genåbne når tekstfeltet bliver synlig igen, medmindre man ikke har cursorerne i feltet mere.
  - Når man har valgt en overkategori, kommer det til at stå i feltet med / … efter det ligesom det er vist i image 9
  - Når man har valgt den endelige kategori skal det stå som i image 10
- Boksen “Filvisning” skal benyttes til at vise et preview af, hvad end job man arbejder på. Så fx arbejder man på et billede, skal det indeholde et thumbnail af dette billede, er det en tekst skal man kunne se et thumbnail at teksten osv. Derudover hvis man klikker på det, skal det være muligt at se en forstørret version af billedet. Hvis det er en tekst, skal den åbne pdf, eller den filtype det er.
- Boksen “Filvisning” skal kun være der hvis der er en fil at vise. Derudover hvis der er en fil som skal vises skal man kun kunne se filen og ikke nogen grå baggrund eller boks rundt om den.
- Man skal også kunne klikke på filen for forstørret format og så have en knap ved siden af krydset der åbner filen i nyt vindue. Når den er i et nyt vindue og du klikker på et andet registrerings job ville filen følge det registrerings job man er på automatisk.
- Start og slut dato skal begge følge denne opsætning.
  - Det skal være et felt, hvor man skriver “dag-måned-år” i feltet.



# Setting up server

In order to set up the server we will be using Gradle and Java where you should use the java file in src/main/java to set up a server where everything for now is saved locally in the browser. Additionally make it work with the client files where the design and functionality is described above.

# Important notes

- All text on the pages should be displayed in danish
- All designs on the pages should adhere to the images in the folder called “design-images”.
- All missing knowledge about functionality if it is not described you should look in the pdf in the folder called samGuide
- These are the specific color codes you are allowed to use for the design of this project
  - Dark blue: \#2E5090
  - Light blue: \#CEDAEF
  - Red color: \#C40000
  - Red (when placed over blue): \#83223E
  - Black: \#000000
  - Dark gray: \#666666
  - Medium gray: \#C2C2C2
  - Light gray: \#F0F0F0

- REALLY IMPORTANT: The web window should fit on all screen sizes. It needs to have a dynamic web design. This means that if I have a smaller, larger, narrow or wide screen the website should make everything fit well on this.
- In the folder “job-images” there are three images. I would like you to create three jobs that contain these images, and it should be possible to work on the their skema.
- Double check all lines and boxes line up with the Design-images there should not be any differences, except for different screen sizes
- When following SAM then the fields that have a dropdown has the equivalent that should be taken from [https\://www\.aarhusarkivet.dk/search](https://www.aarhusarkivet.dk/search) here there are the following list and how it corresponds to our SAM
  - Indholdstype \= Materialetype
  - Emne \= Emnekategori
  - Tilgængelighed \= Tilgængelighed
  - Ophavsretstatus \= Brug af materialer
  - Startdato / slutdato \= Datering

- look in the top header that is shown on all pages where “Aktuelle jobs”, “Registeringssedler”, “Meta data” & “Admin panel” are placed. Here you should remove “Meta data” & “Admin panel”.
  