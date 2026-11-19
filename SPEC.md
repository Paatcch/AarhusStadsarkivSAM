# Aktuelle Jobs-page

Reference Image 1, Image 2, Image 3, and Image 4 when designing this. Images are found in the folder “Design Images”

This is the front page of the program.
The page shows current registrations, which contain registration-jobs
This page should have three tabs that display the following:

- all current registrations owned by the user. This is what is shown by default. This tab should be called “Mine Registreringer”
- all registrations (registrations owned by other users and the user self). This tab should be called “Alle registeringer”
- all registrations that are finished and awaiting proofreading. This tab should be called “Korrektur”

Registrations are displayed in the following format:
Title \| Date of creation \| ID \| Owner \| \# of jobs \| Locked-status
This format is also used in the header above the registrations
The registrations are displayed in a table-like format, as shown in the images

When double-clicking a registration, a corresponding registration-job is opened, and the user is taken to the Registrerings-skema page.

- Locks: when a job is locked it is only the owner of the job who can open it and everyone else can not open it.

## Grouping registrations

Multiple registrations can be grouped together if they are related, this functionality is shown in Image 4\. The registrations share a common title, and are numbered starting at 1\. In this case, only the common title of the registrations is displayed, and users must click an arrow to the left of the title to expand the registrations.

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

The user should be able to search through registrations and registration jobs using the search bar as shown in the images.
This search looks at both titles of registrations/jobs, as well as text in fields within the jobs.
Jobs containing the text that the user types should be displayed in the list of registrations.

## User tab

According to image 1 in the top right corner there is a user button showing the id of the current user. If the mouse hover over this the color should change to a lighter blue to indicate that it is clickable.
When clicked the design should adhere to image 2 displaying the box showing the name of the user, the ID and two buttons. It should be at the very right most of the screen without going beyond the screen.

- Name: for now just a dummy data Name “Christian Jensen Kallensen”
- ID: ID is always the first letter of each Name the user has. for example, for Christian Jensen Kallesen the ID would be CJK.
- button 1 is the settings button but it should not have any functionality other than a hover over it should give it a darker hue (same as for the header)
- button 2 is the log out button, should also not have any functionality other than a hover like button 1 and that the text should turn white as well when hover

# Registreringsskema-page

Designet over siden kan ses i mappen “design-images” på “image 5”. I den vestre side (ca. ⅔) er registreringsskemaet (også kaldt skema). Her indsætter brugeren værdierne i de forskellige felter en registrering består af. Til højre øverst er “Registreringsjobs” som er en liste med de forskellige registreringsjobs, som hver har et skema tilknyttet. Til højre nederst, er der forskellige tools (Navigation, Værktøj, Noter, Opret entitet og en burger menu(til at udvide, så man kan se flere muligheder)).
Generelt kan man scroll igennem de forskellige dele, enten ved at bruge musehjulet eller at holde nede på scrollbarens handle og trække den op eller ned.
Scrollbaren skal have samme design som i image 5 og image 6 i stedet for den standard scrollbar.

**Registreringsjobs:**

- Registeringsjobs nr. 12 er blevet trykket på og derfor er det dens skema man ser i venstre del af vinduet
- Hver registreringsjob har et navn (til venstre) og et id (højre). Man skal kunne ændre navnet ved at dobbeltklikke på navnet. ID skal være unikt og stigende.
- Når musen hover over en af registreringsjobene bliver den formateret på samme måde som nr 12 (blå). Når musen ikke længere hover over den bliver den hvid igen, som de andre.
- I søgefeltet kan man fritekstsøge efter navnet (eksempel job navn) eller ID’et.
- Trykker man på et registeringsjob toggles den mellem valgt (blå) og uvalgt (hvid).
- Der kan være valgt flere registeringsjob på samme tid. Denne funktion fungerer ved at når man bare trykker, vælger man kun en ad gangen. Hvis man så holder shift nede kan man vælge flere på samme tid. Har man markeret et job og man så holder ctrl nede mens man trykker på et job længere nede, markeres alle jobs mellem de to jobs.
- Hvis flere registeringsjobs er valgt, er ét skema synligt til venstre. Hvis et felt er ens i alle registeringer som er valgt (f.eks. hvis startdatoerne er ens) skal denne værdi blive stående i feltet. Hvis de er forskellige, skal der stå “forskellig” i feltet. This is determined field by field.
- Venstreklik på overskriften (Registreringsjobs) og der kommer en mulighed op med at “marker alle jobs”. Når man holder musen hen over skal den blive mere intens og når den er mere intens, skal den farve ikke ramme venstre side af registrerings job menuen.
- Man skal kunne tage fat i dette vindue til venstre og så kunne trække den til venstre/højre for at kunne få den til at fylde mindre eller mere på siden. Dette skal også påvirke Tools menuen. Så når jeg trækker, bliver begge ting lige store.
- Jeg skal kunne rykke rundt på de forskellige jobs placering i listen. Dette skal ikke ændre på jobets ID (eks når jeg rykker job 9 øverst, vil rækkefølgen være 9, 1, 2, …)
- Når vinduet bliver helt lille så er alle menuer står oven i hinanden. Så skal jeg kunne rykke registeringsjobs menuen op og ned for så jeg kan kontrollere hvor meget den fylder. Dette skal foregå dynamisk med tool menu så hvis tools menuen fx fylder 5% inden man trækker, skal den efter også fylde 5% af den nye størrelse. Til sidst skal man (når vinduet er denne størrelse) ikke kunne manipulere denne menu og tools menuen fra side til side.

**Split screen:**

- Split screen er noget som kun kommer hvis jeg trækker et job fra registeringsjobs over til der hvor skemaet er placeret. Det som så sker er at det eksisterende skema bliver halveret og der åbnes et nyt skema med det job som jeg trak over. dermed laves split screen. Der kan maks laves split screen mellem 2 jobs.
- Selve menu for registeringsjobs og tool menu skal forblive som det plejer.
- Når jeg klikker på en af de to jobs skal der være en tynd mørkeblå kant for at signalerer at det er den jeg arbejder på. Dette betyder også at alt funktionalitet med tools menuen og registeringsjobs siden nu kun gælder for dette skema.
- man skal kunne dynamisk ændre hvilken en af skemaerne der fylder mest ved at hive i midten af dem.
- hvis der er to skemaer skal begge skemaer have et lille kryds i højre øverste hjørne. den skal ikke have en ring omkring og når man holder cursoren hen over skal krydset selv blive mørkeblå. Hvis det klikkes skal der gåes tilbage til kun at have det skema på skærmen som ikke blev lukket Der skal også være noget luft mellem krydset og filvisiningerne. Hvis der kun er et skema, skal der ikke være et kryds i hjørnet.
- lukkes et skema gemmes ændringerne som hvis man skrev i et skema og klikkede på et nyt registeringsjob.

**Tools menu:**

- På billede 5 er Navigation valgt og den er derfor mørkeblå. Hvis en af de andre tools bliver valgt, skal den blive blå og resten være hvide.
- Hvis man går ind på en af de andre tools, er indholdet blankt, men tool-titlen skal stadig blive blå (valgt).
- Tools menuen skal kunne trækkes op eller ned således den dækker mere eller mindre af registreingsjobbene.

- Forneden er der de tabs vi har med deres funktionalitet (hvis blank efterlad uden funktionalitet)
- Navigation tab:
  - Her kan brugeren trykke på titlerne (Beskrivelse, Omhandler, Administration, Rettigheder), og så hopper registreringsskemaet hen til det afsnit. Man kan også folde en titel ud og så kan man vælge mellem alle felter, som tilhører den titel. Man kan folde den op igen ved at trykke den lille pil i toppen til højre af boksen.
- Notes tab:
  - Her skal du kunne skrive noter til specifikke jobs.
  - Hvis jeg klikker på et job skrives noten til det job specifikt
  - Hvis jeg markerer flere jobs, kan jeg lave en fælles note. Denne note vil blive tilføjet til alle de individuelle jobs sammen med informationen om at de er i gruppe med de andre filer.
  - Sletter noter ved at slette teksten.
  - Hvis man klikker på en gruppe, markeres de jobs fra gruppen og slettes noten, mens alle jobs i gruppen er markeret, slettes den hos alle.
  - Slettes en gruppe note, mens et enkelt job i gruppen er markeret, slettes noten kun i det enkelte job.
  - man skal kunne skrive i bold, italic og underline. Dette skal også være muligt med de kendte short cuts
  - man skal kunne sætte det op i punktform.
  - Når man klikke på boksen skal musemarkøren være længst til venstre når kassen er tom.
  - Når man skal skrive med bold, italic, underline skal man kunne bruge et shortcut og ikonet skal redigere med det samme når den er aktiveret / deaktiveret
- Værktøj tab:
- Opret entitet tab:
- Grupper tab:
- Hjælp tab:

**Header:**
Den hvide header under den blå (som altid er tilstede), skal altid være synlig inde på registeringsskemasiden.

- At trykke på det 1\. ikon (længst til venstre) lukker registeringsskemasiden og åbner “Aktuelle Jobs” siden. Hvis registreringen ikke er gemt kommer et pop-up op (i samme designstil som resten af billederne i DesignImages), som spørger brugeren om de vil gemme.
- At trykke på det 2\. ikon gemmer registreringen og alle dens tilhørende skemaer.
- At trykke på det 3\. ikon gør ikke noget
- At trykke på det 4\. ikon gør ikke noget

**Registreringsskema (også bare kaldt skema):**

- Se SAM manualen (som kan findes i mappen samGuide) for hvilke felter der skal være i skemaet, i hvilken rækkefølge og hvilke der er obligatoriske
- Her kan brugeren indtaste værdier i felterne.
- Hvis feltet er obligatorisk er kanten rød
- Skemaet er opdelt i afsnit (Beskrivelse, Omhandler, Administration, Rettigheder), som visuelt er opdelt med et fade, som vises over afsnitsoverskriften “Omhandler”.
- I toppen er en sticky header med en oversigt over det valgte skema. Den har job navnet og ID, samt et preview af billedet, hvis registreringen omhandler billeder (den kan vises som en grå boks for nu). Den er sticky så den bliver i toppen af skemaet selvom brugeren scroller. Hvis de trykker på den lille pil, foldes den op, hvilket kan ses på image 6\.
- Der er to størrelser på felter; stor som står på en linje for sig, og lille hvor to står ved siden af hinanden. Hvis de står ved siden af hinanden, skal de have en naturlig sammenhæng og have små værdier (f.eks. start og slut dato) ellers skal feltet være stort.
- Hvis teksten man skriver i et felt kommer hen til højre side af feltet, skal feltet gøres højere, så der er plads til teksten (ligesom i Titel 5 på image 5\)
- Der skal tilføjes en dansk stavekontrol som for nu kun tjekker om ordene er stavet forkert og hvis de er tilføjer en rød squickly line nedenunder. Hvis man venstreklikker over ordet skal man kunne se nogle forslag på korrekt stavemåde inklusiv en knap til ignorer som skal ignorere alle de samme ord på kun den registrering og for den bruger og en knap til tilføj til personlig ordbog som skal ignorere den i alle job registreringer og på tværs af jobs for den bruger (tilføj til ordbog knappen skal ikke have funktionalitet lige nu)
- De menuer der har en drop down menu skal ikke bruge den indbyggede browser dropdown, men derimod en dropdown ligesom VS Code. Når man begynder at skrive i feltet, ville den finde den bedste match. Stilen skal være det samme som resten af programmet. Menuen skal forsvinde når man scroller og tekstfeltet ikke er synlig mere, og genåbne når tekstfeltet bliver synlig igen, medmindre man ikke har cursorerne i feltet mere.
- Boksen “Filvisning” skal benyttes til at vise et preview af, hvad end job man arbejder på. Så fx arbejder man på et billede, skal det indeholde et thumbnail af dette billede, er det en tekst skal man kunne se et thumbnail at teksten osv. Derudover hvis man klikker på det, skal det være muligt at se en forstørret version af billedet. Hvis det er en tekst, skal den åbne pdf, eller den filtype det er.
- Boksen “Filvisning” skal kun være der hvis der er en fil at vise. Derudover hvis der er en fil som skal vises skal man kun kunne se filen og ikke nogen grå baggrund eller boks rundt om den.
- Man skal også kunne klikke på filen for forstørret format og så have en knap ved siden af krydset der åbner filen i nyt vindue. Når den er i et nyt vindue og du klikker på et andet registrerings job ville filen følge det registrerings job man er på automatisk.

## Customizing the registreringsskema
Users should be able to hide fields that they don't need. This is done by pressing a "minus" icon to the right of the field. Users are not able to remove required fields.
Users are able to bring back fields that they have hidden by clicking a "plus" icon, which is placed in the toolbar to the right of the "save" icon. The fields that appear when clicking this icon are grouped in their initial groups.
If the user hides a field which has text in it, the text is saved. Hiding a field should not delete it, it should just not show it. When a field is added back in, it has the same text/values that it had when it was hidden
### Saving templates
Users can save templates based on what fields they have hidden. Two buttons are added to the toolbar which also has the "save" icon, one with the text "Save Template" and the with the text "Add Template". 
**Save Template**
This button saves the current layout of fields, meaning which fields are hidden. The user is prompted to name the template, and it is then moved to a dropdown menu under the *Add Template* button.
**Add Template**
Adding a template to a registreringsskema hides the fields specified by the template.
#### Generally about templates
Saved templates are usable between registreringsskemaer. If a user makes a template, they can apply it to any registreringsskema.
Templates are saved locally.
The user should be able to delete templates in the drop-down menu under **Add Template**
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