import type { AcademyContent } from './types'

export const cs: AcademyContent = {
  'cv-basics': [
    {
      title: 'Proč je životopis tak důležitý',
      content: [
        'Váš životopis je prvním dojmem, který o vás zaměstnavatel získá. Recruiter v průměru stráví prohlížením jednoho CV jen 6-7 sekund. Proto je klíčové, aby váš životopis okamžitě zaujal.',
        'Moderní firmy používají ATS (Applicant Tracking Systems) - software, který životopisy automaticky filtruje. Pokud váš životopis není optimalizovaný, může být vyřazen dříve, než ho uvidí člověk.',
      ],
      tips: [
        'Přizpůsobte životopis každé pozici, na kterou se hlásíte',
        'Používejte klíčová slova z pracovního inzerátu',
      ],
    },
    {
      title: 'Struktura profesionálního životopisu',
      content: [
        '**Kontaktní údaje** - Jméno, telefon, e-mail, LinkedIn, případně portfolio. Adresa není nutná.',
        '**Profesní shrnutí** - 2-3 věty shrnující vaše zkušenosti a cíle. Tohle je nejčtenější část!',
        '**Pracovní zkušenosti** - Chronologicky od nejnovější. U každé pozice uveďte měřitelné úspěchy.',
        '**Vzdělání** - Relevantní vzdělání a certifikáty.',
        '**Dovednosti** - Odborné i měkké dovednosti relevantní pro pozici.',
      ],
      tips: [
        'Používejte akční slovesa: vytvořil, implementoval, zvýšil, optimalizoval',
        'Vyčíslete úspěchy: „zvýšil prodeje o 25 %“',
      ],
    },
    {
      title: 'Časté chyby, kterým se vyhnout',
      content: [
        '**Příliš dlouhý životopis** - Ideálně 1-2 strany. Pro juniora stačí 1 strana.',
        '**Gramatické chyby** - Nechte si životopis zkontrolovat. Chyby působí neprofesionálně.',
        '**Nejednotné formátování** - Používejte v celém dokumentu jednotný styl.',
        '**Irelevantní informace** - Nepište o koníčcích, pokud nesouvisejí s pozicí.',
        '**Lhaní** - Nikdy nelžete. Na pohovoru se to ukáže.',
      ],
      warnings: [
        'Nepřikládejte fotku, pokud to ve vaší zemi není zvykem',
        'Vynechte osobní údaje jako věk nebo rodinný stav',
      ],
    },
    {
      title: 'Optimalizace pro ATS',
      content: [
        'ATS systémy skenují životopisy a hledají klíčová slova. Jak toho využít:',
        '**Používejte jednoduché formátování** - Žádné tabulky, obrázky ani složitá rozvržení.',
        '**Standardní názvy sekcí** - „Pracovní zkušenosti“, ne „Moje cesta“.',
        '**Klíčová slova** - Používejte stejné výrazy jako v inzerátu.',
        '**Formát souboru** - PDF nebo .docx. Nikdy ne obrázek.',
      ],
      tips: [
        'Většina ATS čte shora dolů, zleva doprava',
        'Nejdůležitější informace umístěte na začátek',
      ],
    },
  ],
  'cover-letter': [
    {
      title: 'Proč psát motivační dopis',
      content: [
        'Motivační dopis je vaše příležitost vyprávět příběh, který životopis neřekne. Je to prostor pro vysvětlení vaší motivace a ukázku osobnosti.',
        'I když některé firmy motivační dopisy nečtou, ty, které ano, jim přikládají velkou váhu. Kvalitní motivační dopis vás může odlišit od kandidátů s podobným životopisem.',
      ],
      tips: ['Motivační dopis napište vždy, pokud není výslovně uvedeno, že ho nepotřebují'],
    },
    {
      title: 'Struktura motivačního dopisu',
      content: [
        '**Úvod (1 odstavec)** - Upoutejte pozornost. Uveďte pozici a krátký „háček“ - proč jste ideální kandidát.',
        '**Hlavní část (2-3 odstavce)** - Rozveďte 2-3 klíčové zkušenosti nebo úspěchy. Propojte je s požadavky pozice.',
        '**Závěr (1 odstavec)** - Shrňte, proč jste správná volba. Vyjádřete nadšení a zakončete výzvou k akci.',
      ],
      tips: [
        'Celková délka by měla být 250-400 slov',
        'Každý odstavec by měl mít jednu hlavní myšlenku',
      ],
    },
    {
      title: 'Personalizace je klíčová',
      content: [
        'Obecný motivační dopis je horší než žádný. Vždy ho personalizujte:',
        '**Oslovte konkrétní osobu** - Pokud neznáte jméno, zjistěte ho na LinkedInu.',
        '**Zmiňte firmu jménem** - A ukažte, že jste si o ní něco zjistili.',
        '**Propojte své zkušenosti** - S konkrétními požadavky z inzerátu.',
        '**Ukažte nadšení** - Pro danou firmu a pozici.',
      ],
      warnings: [
        'Nikdy neposílejte stejný dopis na více pozic',
        'Zkontrolujte, zda jste změnili všechny názvy firem',
      ],
    },
    {
      title: 'Technika storytellingu',
      content: [
        'Nejlepší motivační dopisy vyprávějí příběh. Místo „mám 5 let zkušeností“ zkuste:',
        '„Když jsem před 5 lety začínal v marketingu, mým prvním projektem byla malá kampaň pro lokální startup. Dnes vedu tým, který spravuje rozpočty v milionech...“',
        'Příběh zaujme víc než suchá fakta a recruiteři si ho zapamatují.',
      ],
      tips: ['Používejte konkrétní příklady', 'Ukažte proměnu nebo růst'],
    },
  ],
  'job-search': [
    {
      title: 'Vytvořte si strategii',
      content: [
        'Hledání práce bez strategie je jako hledání jehly v kupce sena. Začněte tím, že si ujasníte:',
        '**Co hledáte** - Typ pozice, obor, velikost firmy.',
        '**Kde hledáte** - Lokalita, možnost práce na dálku.',
        '**Co nabízíte** - Vaše jedinečné dovednosti a zkušenosti.',
        '**Jaký je váš časový plán** - Kdy potřebujete novou práci?',
      ],
      tips: ['Vytvořte si tabulku pro sledování přihlášek', 'Stanovte si denní/týdenní cíle'],
    },
    {
      title: 'Kde hledat práci',
      content: [
        '**Pracovní portály** - LinkedIn, Jobs.cz, Prace.cz, Indeed. Nastavte si upozornění.',
        '**Firemní weby** - Sledujte kariérní sekce firem, které vás zajímají.',
        '**Networking** - 60-80 % pozic se nikdy neinzeruje. Networking je klíčový.',
        '**Recruiteři** - Budujte si vztahy s recruitery ve svém oboru.',
        '**Sociální sítě** - LinkedIn, ale i Twitter a facebookové skupiny.',
      ],
    },
    {
      title: 'Skrytý trh práce',
      content: [
        'Většina pozic se nikdy veřejně neinzeruje. Jak se k nim dostat?',
        '**Informativní rozhovory** - Požádejte lidi z oboru o 20minutový rozhovor.',
        '**Přímé oslovení** - Napište hiring managerovi, i když firma neinzeruje.',
        '**Absolventské sítě** - Spojte se s absolventy své školy.',
        '**Profesní sdružení** - Buďte aktivní v odborných komunitách.',
      ],
      tips: [
        'Při informativních rozhovorech se přímo neptejte na práci',
        'Budujte vztahy dlouhodobě, ne jen když práci potřebujete',
      ],
    },
    {
      title: 'Organizace a sledování',
      content: [
        'Sledujte všechny své přihlášky v tabulce nebo v aplikaci:',
        '**Firma a pozice** - Kam jste se přihlásili.',
        '**Datum přihlášky** - Kdy jste ji odeslali.',
        '**Kontaktní osoba** - Pokud znáte recruitera.',
        '**Stav** - Odesláno, pohovor naplánován, zamítnuto atd.',
        '**Poznámky** - Co jste se naučili, úkoly k follow-upu.',
      ],
      tips: [
        'Nastavte si připomínky na follow-up po 1-2 týdnech',
        'Analyzujte, které kanály přinášejí nejlepší výsledky',
      ],
    },
  ],
  linkedin: [
    {
      title: 'Optimalizace profilu',
      content: [
        'Váš profil na LinkedInu je váš online životopis. Optimalizujte každou sekci:',
        '**Profilová fotka** - Profesionální fotka s přátelským úsměvem. Profily s fotkou mají až 21x vyšší návštěvnost.',
        '**Banner** - Využijte ho k prezentaci svého oboru nebo značky.',
        '**Headline** - Ne jen „Software Developer“. Přidejte hodnotu: „Software Developer | Pomáhám startupům škálovat“.',
        '**Sekce Info** - 3-5 odstavců o vašich zkušenostech, zájmech a cílech. Pište v první osobě.',
      ],
      tips: [
        'Používejte klíčová slova, aby vás recruiteři našli',
        'Zapněte odznak „Open to Work“, pokud aktivně hledáte',
      ],
    },
    {
      title: 'Budování sítě kontaktů',
      content: [
        '**Kvalita > kvantita** - Spojujte se s lidmi, se kterými máte skutečný vztah.',
        '**Personalizované pozvánky** - Vždy připojte krátkou zprávu, proč se chcete spojit.',
        '**Sledujte influencery** - Ve svém oboru, a jejich příspěvky také komentujte.',
        '**Odpovídejte na zprávy** - LinkedIn měří, jak rychle reagujete.',
      ],
    },
    {
      title: 'Obsahová strategie',
      content: [
        'Aktivita na LinkedInu výrazně zvyšuje vaši viditelnost:',
        '**Sdílejte know-how** - Co jste se ve své práci naučili?',
        '**Komentujte** - Smysluplné komentáře vás zviditelní.',
        '**Publikujte pravidelně** - Alespoň 1-2x týdně.',
        '**Zapojujte se** - Lajkujte a sdílejte příspěvky své sítě.',
      ],
      tips: [
        'Nejlepší čas na publikování je ráno v pracovní dny',
        'Příspěvky s obrázky mají 2x větší dosah',
      ],
    },
    {
      title: 'Oslovení recruiterů',
      content: [
        'LinkedIn je plný recruiterů. Jak je oslovit:',
        '**Nečekejte, že vás najdou** - Buďte proaktivní.',
        '**Personalizované zprávy** - Ukažte, že jste si prohlédli jejich profil.',
        '**Buďte konkrétní** - Co hledáte a jaké máte zkušenosti.',
        '**Follow-up** - Pokud neodpoví, napište znovu za týden.',
      ],
      warnings: [
        'Neposílejte obecné zprávy typu „Hledám práci“',
        'Nebuďte neodbytní, pokud neodpovídají',
      ],
    },
  ],
  'interview-prep': [
    {
      title: 'Průzkum před pohovorem',
      content: [
        'Důkladný průzkum je základem úspěchu na pohovoru:',
        '**O firmě** - Produkty/služby, historie, hodnoty, kultura, aktuální novinky.',
        '**O pozici** - Pozorně si přečtěte popis a určete klíčové požadavky.',
        '**O lidech** - Profily na LinkedInu těch, se kterými budete mluvit.',
        '**O oboru** - Trendy, konkurence, výzvy.',
      ],
      tips: ['Připravte si 3-5 otázek na firmu', 'Během pohovoru zmiňte něco konkrétního o firmě'],
    },
    {
      title: 'Časté otázky a jak na ně odpovídat',
      content: [
        '**„Řekněte mi něco o sobě“** - 2minutový pitch: kdo jste, čeho jste dosáhli, proč jste tady.',
        '**„Proč chcete tuto pozici?“** - Propojte své cíle s tím, co firma nabízí.',
        '**„Jaké jsou vaše silné stránky?“** - 2-3 relevantní dovednosti s příklady.',
        '**„Jaké jsou vaše slabé stránky?“** - Skutečná slabina + co děláte pro zlepšení.',
        '**„Kde se vidíte za 5 let?“** - Ukažte ambice, ale i loajalitu.',
      ],
    },
    {
      title: 'Metoda STAR',
      content: [
        'U behaviorálních otázek („Popište situaci, kdy...“) použijte STAR:',
        '**Situation** - Popište kontext a pozadí.',
        '**Task** - Jaký byl váš úkol nebo odpovědnost?',
        '**Action** - Co konkrétně jste udělali?',
        '**Result** - Jaký byl výsledek? Ideálně v číslech.',
      ],
      tips: ['Připravte si 5-7 STAR příběhů ze své kariéry', 'Trénujte nahlas, ne jen v hlavě'],
    },
    {
      title: 'Den pohovoru',
      content: [
        '**Přijďte dříve** - 10-15 minut před začátkem.',
        '**Oblečení** - Raději formálnější. Pokud si nejste jistí, zeptejte se recruitera.',
        '**Řeč těla** - Pevný stisk ruky, oční kontakt, úsměv.',
        '**Aktivní naslouchání** - Nepřerušujte, ptejte se doplňující otázky.',
        '**Poznámky** - Dělat si během pohovoru poznámky je v pořádku.',
      ],
      warnings: [
        'Nenechte se rušit telefonem - vypněte ho',
        'Nekritizujte předchozího zaměstnavatele',
      ],
    },
  ],
  'salary-negotiation': [
    {
      title: 'Příprava je všechno',
      content: [
        'Před jakýmkoli vyjednáváním si udělejte domácí úkol:',
        '**Průzkum mezd** - Glassdoor, Platy.cz, LinkedIn Salary, platové průzkumy.',
        '**Znejte svou hodnotu** - Jaké jsou vaše jedinečné zkušenosti a dovednosti?',
        '**Stanovte si rozpětí** - Minimum, ideál, maximum.',
        '**Zvažte celý balíček** - Nejen základní mzdu, ale i bonusy, equity a benefity.',
      ],
      tips: ['Kdo první řekne číslo, obvykle prohrává', 'Pokud na vás tlačí, uveďte rozpětí'],
    },
    {
      title: 'Kdy vyjednávat',
      content: [
        '**Počkejte na nabídku** - Vyjednávejte až ve chvíli, kdy máte oficiální nabídku.',
        '**Nehrňte se do první nabídky** - Téměř vždy je prostor k vyjednávání.',
        '**Dejte si čas** - Je v pořádku požádat o 24-48 hodin na rozmyšlenou.',
        '**Nedávejte najevo zoufalství** - I když práci nutně potřebujete.',
      ],
    },
    {
      title: 'Techniky vyjednávání',
      content: [
        '**Kotvěte vysoko** - Pokud musíte číslo říct první, začněte výš.',
        '**Používejte „my“** - „Jak se můžeme dostat blíž k X?“ místo „Chci X“.',
        '**Mlčení je zlato** - Po svém požadavku mlčte. Nechte odpovědět druhou stranu.',
        '**Buďte připraveni odejít** - To je vaše největší vyjednávací síla.',
        '**Win-win přístup** - Cílem není „vyhrát“, ale najít řešení pro obě strany.',
      ],
      tips: [
        'Vyjednávejte e-mailem, pokud ústní vyjednávání není vaše silná stránka',
        'Mějte alternativy (jiné nabídky)',
      ],
    },
    {
      title: 'Co dalšího vyjednávat',
      content: [
        'Pokud firma nemůže zvýšit plat, zkuste:',
        '**Nástupní bonus** - Jednorázový bonus při nástupu.',
        '**Flexibilita** - Práce na dálku, flexibilní pracovní doba.',
        '**Dovolená** - Více dní volna.',
        '**Vzdělávání** - Kurzy, konference, certifikáty.',
        '**Revize za 6 měsíců** - Pokud nemohou teď, kdy budou moci?',
      ],
    },
  ],
  'personal-brand': [
    {
      title: 'Co je osobní značka',
      content: [
        'Vaše osobní značka je to, co o vás lidé říkají, když nejste v místnosti. Je to kombinace:',
        '**Vašich dovedností** - V čem jste expert?',
        '**Vašich hodnot** - Co je pro vás důležité?',
        '**Vašeho příběhu** - Jak jste se dostali tam, kde jste?',
        '**Vaší prezentace** - Jak komunikujete navenek?',
      ],
    },
    {
      title: 'Online přítomnost',
      content: [
        'V digitální době si vás lidé googlí. Co najdou?',
        '**LinkedIn** - Základní pilíř profesní přítomnosti.',
        '**Osobní web/portfolio** - Ukažte svou práci.',
        '**GitHub/Dribbble/Behance** - Platforma relevantní pro váš obor.',
        '**Sociální sítě** - Konzistentní profesionální obraz.',
        '**Blog/newsletter** - Sdílejte své znalosti.',
      ],
      tips: [
        'Vygooglete sami sebe a opravte problematické výsledky',
        'Kupte si doménu se svým jménem',
      ],
    },
    {
      title: 'Thought leadership',
      content: [
        'Staňte se autoritou ve svém oboru:',
        '**Pište články** - Na LinkedIn, Medium nebo vlastní blog.',
        '**Přednášejte** - Na meetupech, konferencích, webinářích.',
        '**Učte** - Mentoring, kurzy, tutoriály.',
        '**Komentujte aktuální témata** - Váš pohled na trendy v oboru.',
      ],
    },
    {
      title: 'Konzistence a autenticita',
      content: [
        '**Buďte konzistentní** - Stejný vizuál, tón a sdělení napříč platformami.',
        '**Buďte autentičtí** - Nesnažte se být někým jiným. Lidé faleš vycítí.',
        '**Buďte trpěliví** - Budování značky trvá měsíce i roky.',
        '**Buďte aktivní** - Pravidelnost je klíčová.',
      ],
      warnings: [
        'Nesdílejte kontroverzní politické názory na profesním profilu',
        'Držte se dál od online hádek',
      ],
    },
  ],
  'career-change': [
    {
      title: 'Je změna kariéry pro vás?',
      content: [
        'Než začnete, položte si tyto otázky:',
        '**Proč chcete změnu?** - Únava z práce? Touha po novém? Finanční důvody?',
        '**Co vás baví?** - Jaké činnosti vás naplňují?',
        '**Co jste ochotni obětovat?** - Čas, peníze, status?',
        '**Jaký je váš časový horizont?** - Některé změny trvají roky.',
      ],
      tips: [
        'Vyzkoušejte si novou kariéru dřív, než se do ní pustíte naplno',
        'Mluvte s lidmi, kteří už dělají to, co chcete dělat vy',
      ],
    },
    {
      title: 'Identifikujte přenositelné dovednosti',
      content: [
        'I když měníte obor, mnoho dovedností si vezmete s sebou:',
        '**Měkké dovednosti** - Komunikace, leadership, řešení problémů.',
        '**Technické dovednosti** - Excel, prezentace, analýza dat.',
        '**Oborové znalosti** - Regulace, procesy, kontakty.',
        'Udělejte si inventuru všech dovedností a určete ty přenositelné.',
      ],
    },
    {
      title: 'Plán rekvalifikace',
      content: [
        '**Identifikujte mezery** - Co vám pro novou kariéru chybí?',
        '**Vzdělávání** - Kurzy, certifikáty, bootcampy, formální vzdělání.',
        '**Praxe** - Dobrovolnictví, freelance projekty, stáže.',
        '**Vedlejší projekty** - Budujte portfolio ještě před změnou.',
        '**Networking** - Budujte kontakty v novém oboru.',
      ],
      tips: ['Začněte se vzdělávat při současné práci', 'Zvažte postupný přechod místo skoku'],
    },
    {
      title: 'Jak změnu prezentovat',
      content: [
        'Jak vysvětlit změnu kariéry na pohovoru:',
        '**Pozitivní framing** - Neodcházíte OD něčeho, jdete K něčemu.',
        '**Příběh** - Vysvětlete logiku své cesty.',
        '**Důkazy** - Ukažte, že to myslíte vážně (vzdělání, projekty).',
        '**Nadšení** - Vaše energie přesvědčí víc než životopis.',
      ],
      warnings: ['Nekritizujte svůj předchozí obor', 'Nebuďte ohledně změny v defenzivě'],
    },
  ],
}
