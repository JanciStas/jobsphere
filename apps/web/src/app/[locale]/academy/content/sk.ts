import type { AcademyContent } from './types'

// Source language. Other locales are translations of this file.
export const sk: AcademyContent = {
  'cv-basics': [
    {
      title: 'Prečo je CV také dôležité',
      content: [
        'Váš životopis je prvým dojmom, ktorý o vás zamestnávateľ získa. V priemere strávi recruiter len 6-7 sekúnd prezeraním jedného CV. Preto je kľúčové, aby váš životopis okamžite zaujal.',
        'Moderné firmy používajú ATS (Applicant Tracking Systems) - softvér, ktorý automaticky filtruje životopisy. Ak váš CV nie je optimalizovaný, môže byť vyradený ešte predtým, než ho človek uvidí.',
      ],
      tips: [
        'Prispôsobte CV každej pozícii, na ktorú sa hlásite',
        'Používajte kľúčové slová z pracovného inzerátu',
      ],
    },
    {
      title: 'Štruktúra profesionálneho CV',
      content: [
        '**Kontaktné údaje** - Meno, telefón, email, LinkedIn, prípadne portfólio. Adresa nie je nutná.',
        '**Profesionálny súhrn** - 2-3 vety zhŕňajúce vaše skúsenosti a ciele. Toto je najčítanejšia časť!',
        '**Pracovné skúsenosti** - Chronologicky od najnovšej. Pre každú pozíciu uveďte merateľné úspechy.',
        '**Vzdelanie** - Relevantné vzdelanie a certifikáty.',
        '**Zručnosti** - Technické aj mäkké zručnosti relevantné pre pozíciu.',
      ],
      tips: [
        'Používajte akčné slovesá: vytvoril, implementoval, zvýšil, optimalizoval',
        'Kvantifikujte úspechy: "zvýšil predaj o 25%"',
      ],
    },
    {
      title: 'Časté chyby, ktorým sa vyhnúť',
      content: [
        '**Príliš dlhé CV** - Ideálne 1-2 strany. Pre juniora stačí 1 strana.',
        '**Gramatické chyby** - Nechajte si CV skontrolovať. Chyby pôsobia neprofesionálne.',
        '**Nekonzistentné formátovanie** - Používajte jednotný štýl v celom dokumente.',
        '**Irelevantné informácie** - Nepíšte o hobby, ak nesúvisí s pozíciou.',
        '**Klamstvo** - Nikdy neklamte. Na pohovore sa to odhalí.',
      ],
      warnings: [
        'Nepoužívajte fotku, ak to nie je bežné vo vašej krajine',
        'Vynechajte osobné údaje ako vek alebo rodinný stav',
      ],
    },
    {
      title: 'ATS optimalizácia',
      content: [
        'ATS systémy skenujú CV a hľadajú kľúčové slová. Tu je ako to využiť:',
        '**Používajte jednoduché formátovanie** - Žiadne tabuľky, obrázky alebo komplikované rozloženia.',
        '**Štandardné názvy sekcií** - "Pracovné skúsenosti", nie "Moja cesta".',
        '**Kľúčové slová** - Používajte rovnaké výrazy ako sú v inzeráte.',
        '**Formát súboru** - PDF alebo .docx. Nikdy nie obrázok.',
      ],
      tips: [
        'Väčšina ATS číta zhora nadol, zľava doprava',
        'Umiestnite najdôležitejšie informácie na začiatok',
      ],
    },
  ],
  'cover-letter': [
    {
      title: 'Prečo písať motivačný list',
      content: [
        'Motivačný list je vaša príležitosť prerozprávať príbeh, ktorý CV nemôže povedať. Je to priestor na vysvetlenie vašej motivácie a ukázanie osobnosti.',
        'Aj keď niektoré firmy motivačné listy nečítajú, tie ktoré áno, im prikladajú veľkú váhu. Kvalitný motivačný list vás môže odlíšiť od kandidátov s podobným CV.',
      ],
      tips: ['Vždy napíšte motivačný list, ak nie je výslovne uvedené, že ho nepotrebujete'],
    },
    {
      title: 'Štruktúra motivačného listu',
      content: [
        '**Úvod (1 odstavec)** - Zaujmite pozornosť. Uveďte pozíciu a krátky "hook" - prečo ste ideálny kandidát.',
        '**Telo (2-3 odstavce)** - Rozviňte 2-3 kľúčové skúsenosti alebo úspechy. Prepojte ich s požiadavkami pozície.',
        '**Záver (1 odstavec)** - Zosumarizujte, prečo ste správna voľba. Vyjadrite nadšenie a zahrňte výzvu k akcii.',
      ],
      tips: [
        'Celková dĺžka by mala byť 250-400 slov',
        'Každý odstavec by mal mať jeden hlavný bod',
      ],
    },
    {
      title: 'Personalizácia je kľúč',
      content: [
        'Generický motivačný list je horšie než žiadny. Vždy personalizujte:',
        '**Adresujte konkrétnej osobe** - Ak neviete meno, zistite ho na LinkedIn.',
        '**Spomeňte firmu menom** - A ukážte, že ste si urobili výskum.',
        '**Prepojte svoje skúsenosti** - S konkrétnymi požiadavkami z inzerátu.',
        '**Ukážte nadšenie** - Pre danú firmu a pozíciu.',
      ],
      warnings: [
        'Nikdy neposielajte rovnaký list na viac pozícií',
        'Skontrolujte, či ste zmenili všetky názvy firiem',
      ],
    },
    {
      title: 'Storytelling technika',
      content: [
        'Najlepšie motivačné listy rozprávajú príbeh. Namiesto "mám 5 rokov skúseností" skúste:',
        '"Keď som pred 5 rokmi začínal v marketingu, môj prvý projekt bol malá kampaň pre lokálny startup. Dnes vediem tím, ktorý spravuje rozpočty v miliónoch..."',
        'Príbeh zaujme viac ako suché fakty a recruiteri si ho zapamätajú.',
      ],
      tips: ['Používajte konkrétne príklady', 'Ukážte transformáciu alebo rast'],
    },
  ],
  'job-search': [
    {
      title: 'Vytvorte si stratégiu',
      content: [
        'Hľadanie práce bez stratégie je ako hľadanie ihly v kope sena. Začnite tým, že si definujete:',
        '**Čo hľadáte** - Typ pozície, odvetvie, veľkosť firmy.',
        '**Kde hľadáte** - Geografická lokalita, možnosť remote práce.',
        '**Čo ponúkate** - Vaše jedinečné zručnosti a skúsenosti.',
        '**Aký je váš časový plán** - Kedy potrebujete novú prácu?',
      ],
      tips: ['Vytvorte si tabuľku na sledovanie prihlášok', 'Stanovte si denné/týždenné ciele'],
    },
    {
      title: 'Kde hľadať prácu',
      content: [
        '**Job portály** - LinkedIn, Profesia, Kariéra.sk, Indeed. Nastavte si upozornenia.',
        '**Firemné stránky** - Sledujte kariérne sekcie firiem, ktoré vás zaujímajú.',
        '**Networking** - 60-80% pozícií sa nikdy neinzeruje. Networking je kľúčový.',
        '**Recruiteri** - Vytvorte si vzťahy s recruitermi vo vašom odbore.',
        '**Sociálne siete** - LinkedIn, ale aj Twitter a Facebook skupiny.',
      ],
    },
    {
      title: 'Skrytý trh práce',
      content: [
        'Väčšina pozícií sa nikdy verejne neinzeruje. Ako sa k nim dostať?',
        '**Informatívne rozhovory** - Požiadajte ľudí v odbore o 20-minútový rozhovor.',
        '**Priame oslovenie** - Napíšte hiring managerovi, aj keď firma neinzeruje.',
        '**Alumni siete** - Spojte sa s absolventmi vašej školy.',
        '**Profesijné združenia** - Buďte aktívny v odborných komunitách.',
      ],
      tips: [
        'Pri informatívnych rozhovoroch nepýtajte priamo prácu',
        'Budujte vzťahy dlhodobo, nie len keď potrebujete prácu',
      ],
    },
    {
      title: 'Organizácia a sledovanie',
      content: [
        'Sledujte všetky svoje prihlášky v tabuľke alebo v aplikácii:',
        '**Firma a pozícia** - Kde ste sa prihlásili.',
        '**Dátum prihlášky** - Kedy ste to poslali.',
        '**Kontaktná osoba** - Ak poznáte recruitera.',
        '**Status** - Odoslané, pohovor naplánovaný, zamietnuté, atď.',
        '**Poznámky** - Čo ste sa naučili, followup úlohy.',
      ],
      tips: [
        'Nastavte si pripomienky na followup po 1-2 týždňoch',
        'Analyzujte, ktoré kanály prinášajú najlepšie výsledky',
      ],
    },
  ],
  linkedin: [
    {
      title: 'Optimalizácia profilu',
      content: [
        'Váš LinkedIn profil je váš online životopis. Optimalizujte každú sekciu:',
        '**Profilová fotka** - Profesionálna fotka s priateľským úsmevom. Fotky zvyšujú návštevnosť o 21x.',
        '**Banner** - Využite na ukázanie vašej oblasti alebo značky.',
        '**Headline** - Nie len "Software Developer". Pridajte hodnotu: "Software Developer | Pomáham startupom škálovať".',
        '**About sekcia** - 3-5 odstavcov o vašich skúsenostiach, záujmoch a cieľoch. Píšte v prvej osobe.',
      ],
      tips: [
        'Používajte kľúčové slová, aby vás recruiteri našli',
        'Zapnite "Open to Work" badge, ak aktívne hľadáte',
      ],
    },
    {
      title: 'Budovanie siete',
      content: [
        '**Kvalita > kvantita** - Spojte sa s ľuďmi, s ktorými máte skutočný vzťah.',
        '**Personalizované pozvánky** - Vždy napíšte krátku správu, prečo sa chcete spojiť.',
        '**Sledujte influencerov** - Vo vašom odbore, ale aj komentujte ich príspevky.',
        '**Odpovedajte na správy** - LinkedIn meria vašu responzívnosť.',
      ],
    },
    {
      title: 'Content stratégia',
      content: [
        'Byť aktívny na LinkedIn výrazne zvyšuje vašu viditeľnosť:',
        '**Zdieľajte know-how** - Čo ste sa naučili vo vašej práci?',
        '**Komentujte** - Zmysluplné komentáre vás zviditeľnia.',
        '**Postujte pravidelne** - Aspoň 1-2x týždenne.',
        '**Engagujte sa** - Lajkujte a zdieľajte príspevky vašej siete.',
      ],
      tips: [
        'Najlepší čas na posting je ráno v pracovných dňoch',
        'Posty s obrázkami majú 2x väčší dosah',
      ],
    },
    {
      title: 'Oslovenie recruiterov',
      content: [
        'LinkedIn je plný recruiterov. Ako ich osloviť:',
        '**Nečakajte, že vás nájdu** - Buďte proaktívni.',
        '**Personalizované správy** - Ukážte, že ste si pozreli ich profil.',
        '**Buďte konkrétni** - Čo hľadáte, aké sú vaše skúsenosti.',
        '**Followup** - Ak neodpovedia, napíšte o týždeň znova.',
      ],
      warnings: [
        'Neposielajte generické správy "Hľadám prácu"',
        'Nebuďte agresívni ak neodpovedia',
      ],
    },
  ],
  'interview-prep': [
    {
      title: 'Výskum pred pohovorom',
      content: [
        'Dôkladný výskum je základ úspechu na pohovore:',
        '**O firme** - Produkty/služby, história, hodnoty, kultúra, nedávne novinky.',
        '**O pozícii** - Detailne si prečítajte popis, identifikujte kľúčové požiadavky.',
        '**O ľuďoch** - LinkedIn profily tých, s kým budete hovoriť.',
        '**O odvetví** - Trendy, konkurencia, výzvy.',
      ],
      tips: ['Pripravte si 3-5 otázok na firmu', 'Spomeňte niečo konkrétne o firme počas pohovoru'],
    },
    {
      title: 'Časté otázky a ako odpovedať',
      content: [
        '**"Povedzte mi o sebe"** - 2-minutový pitch: kto ste, čo ste dosiahli, prečo ste tu.',
        '**"Prečo chcete túto pozíciu?"** - Prepojte vaše ciele s tým, čo firma ponúka.',
        '**"Aké sú vaše silné stránky?"** - 2-3 relevatné zručnosti s príkladmi.',
        '**"Aké sú vaše slabé stránky?"** - Skutočná slabina + čo robíte pre zlepšenie.',
        '**"Kde sa vidíte o 5 rokov?"** - Ukážte ambície, ale aj lojalitu.',
      ],
    },
    {
      title: 'STAR metóda',
      content: [
        'Pre behaviorálne otázky ("Povedzte mi o situácii, keď...") použite STAR:',
        '**Situation** - Popíšte kontext a pozadie.',
        '**Task** - Aká bola vaša úloha alebo zodpovednosť?',
        '**Action** - Čo konkrétne ste urobili?',
        '**Result** - Aký bol výsledok? Ideálne s číslami.',
      ],
      tips: ['Pripravte si 5-7 STAR príbehov z vašej kariéry', 'Cvičte nahlas, nie len v hlave'],
    },
    {
      title: 'Deň pohovoru',
      content: [
        '**Príďte skôr** - 10-15 minút pred začiatkom.',
        '**Oblečenie** - Radšej formálnejšie. Ak neviete, opýtajte sa recruitera.',
        '**Body language** - Pevný stisk ruky, očný kontakt, úsmev.',
        '**Aktívne počúvanie** - Neprerušujte, pýtajte sa doplňujúce otázky.',
        '**Poznámky** - Je OK si robiť poznámky počas pohovoru.',
      ],
      warnings: [
        'Nevyrušujte telefónom - vypnite ho',
        'Nekritizujte predchádzajúceho zamestnávateľa',
      ],
    },
  ],
  'salary-negotiation': [
    {
      title: 'Príprava je všetko',
      content: [
        'Pred akýmkoľvek vyjednávaním si urobte domácu úlohu:',
        '**Výskum miezd** - Glassdoor, Platy.sk, LinkedIn Salary, prieskumy.',
        '**Poznajte svoju hodnotu** - Aké sú vaše unikátne skúsenosti a zručnosti?',
        '**Stanovte si rozsah** - Minimum, ideál, maximum.',
        '**Zvážte celý balík** - Nie len základnú mzdu, ale aj bonusy, equity, benefity.',
      ],
      tips: ['Prvý kto povie číslo, obvykle prehráva', 'Ak vás tlačia, dajte rozsah'],
    },
    {
      title: 'Kedy vyjednávať',
      content: [
        '**Počkajte na ponuku** - Vyjednávajte až keď máte oficiálnu ponuku.',
        '**Neskákajte na prvú ponuku** - Takmer vždy je priestor na vyjednávanie.',
        '**Dajte si čas** - Je OK požiadať o 24-48 hodín na rozmyslenie.',
        '**Neukazujte zúfalstvo** - Aj keď prácu nutne potrebujete.',
      ],
    },
    {
      title: 'Techniky vyjednávania',
      content: [
        '**Anchor vysoký** - Ak musíte povedať číslo prvý, začnite vyššie.',
        '**Používajte "my"** - "Ako sa môžeme dostať bližšie k X?" namiesto "Ja chcem X".',
        '**Silence is golden** - Po vašej požiadavke buďte ticho. Nechajte ich odpovedať.',
        '**Buďte pripravení odísť** - Najväčšia vyjednávacia sila.',
        '**Win-win mindset** - Cieľom nie je "vyhrať", ale nájsť riešenie pre obe strany.',
      ],
      tips: [
        'Vyjednávajte e-mailom, ak nie ste silný vo verbálnom vyjednávaní',
        'Majte alternatívy (iné ponuky)',
      ],
    },
    {
      title: 'Čo ešte vyjednávať',
      content: [
        'Ak firma nemôže zvýšiť plat, skúste:',
        '**Sign-on bonus** - Jednorazový bonus pri nástupe.',
        '**Flexibilita** - Remote práca, flexibilný pracovný čas.',
        '**Dovolenka** - Viac dní voľna.',
        '**Vzdelávanie** - Kurzy, konferencie, certifikáty.',
        '**Review za 6 mesiacov** - Ak teraz nemôžu, kedy môžu?',
      ],
    },
  ],
  'personal-brand': [
    {
      title: 'Čo je osobná značka',
      content: [
        'Vaša osobná značka je to, čo o vás ľudia hovoria, keď nie ste v miestnosti. Je to kombinácia:',
        '**Vašich zručností** - V čom ste expertom?',
        '**Vašich hodnôt** - Čo je pre vás dôležité?',
        '**Vášho príbehu** - Ako ste sa dostali tam, kde ste?',
        '**Vašej prezentácie** - Ako komunikujete navonok?',
      ],
    },
    {
      title: 'Online prítomnosť',
      content: [
        'V digitálnom veku vás ľudia googlia. Čo nájdu?',
        '**LinkedIn** - Základný pilier profesionálnej prítomnosti.',
        '**Osobný web/portfólio** - Ukážte svoju prácu.',
        '**GitHub/Dribbble/Behance** - Platform relevantný pre váš odbor.',
        '**Sociálne siete** - Konzistentný profesionálny obraz.',
        '**Blog/Newsletter** - Zdieľajte svoje znalosti.',
      ],
      tips: [
        'Google si sám seba a opravte problematické výsledky',
        'Kúpte si doménu so svojím menom',
      ],
    },
    {
      title: 'Thought leadership',
      content: [
        'Staňte sa autoritou vo vašom odbore:',
        '**Píšte články** - Na LinkedIn, Medium, vlastný blog.',
        '**Prednášajte** - Na meetupoch, konferenciách, webinároch.',
        '**Učte** - Mentoring, kurzy, tutoriály.',
        '**Komentujte aktuálne témy** - Vaša perspektíva na trendy v odbore.',
      ],
    },
    {
      title: 'Konzistencia a autenticita',
      content: [
        '**Buďte konzistentní** - Rovnaký vizuál, tón, messaging naprieč platformami.',
        '**Buďte autentickí** - Nesnažte sa byť niekto iný. Ľudia vycítia falošnosť.',
        '**Buďte trpezliví** - Budovanie značky trvá mesiace a roky.',
        '**Buďte aktívni** - Pravidelnosť je kľúčová.',
      ],
      warnings: [
        'Nezdieľajte kontroverzné politické názory pod profesionálnym profilom',
        'Držte sa ďaleko od online hádok',
      ],
    },
  ],
  'career-change': [
    {
      title: 'Je zmena kariéry pre vás?',
      content: [
        'Predtým než začnete, položte si tieto otázky:',
        '**Prečo chcete zmenu?** - Únava z práce? Túžba po novom? Finančné dôvody?',
        '**Čo vás baví?** - Aké aktivity vás napĺňajú?',
        '**Čo ste ochotní obetovať?** - Čas, peniaze, status?',
        '**Aký je váš časový horizont?** - Niektoré zmeny trvajú roky.',
      ],
      tips: [
        'Skúste si novú kariéru pred plným commitmentom',
        'Hovorte s ľuďmi, ktorí už robia to, čo chcete',
      ],
    },
    {
      title: 'Identifikujte transferable skills',
      content: [
        'Aj keď meníte odbor, veľa zručností sa prenáša:',
        '**Mäkké zručnosti** - Komunikácia, leadership, riešenie problémov.',
        '**Technické zručnosti** - Excel, prezentácie, analýza dát.',
        '**Odborové znalosti** - Regulácie, procesy, kontakty.',
        'Urobte si inventúru všetkých zručností a identifikujte tie prenositeľné.',
      ],
    },
    {
      title: 'Plán prekvalifikácie',
      content: [
        '**Identifikujte medzery** - Čo vám chýba pre novú kariéru?',
        '**Vzdelávanie** - Kurzy, certifikáty, bootcampy, formálne vzdelanie.',
        '**Prax** - Dobrovoľníctvo, freelance projekty, stáže.',
        '**Side projekty** - Budujte portfólio ešte pred zmenou.',
        '**Networking** - Budujte kontakty v novom odbore.',
      ],
      tips: ['Začnite sa vzdelávať popri súčasnej práci', 'Zvážte postupný prechod namiesto skok'],
    },
    {
      title: 'Prezentácia zmeny',
      content: [
        'Ako vysvetliť zmenu kariéry na pohovore:',
        '**Pozitívny framing** - Nejdete OD niečoho, idete K niečomu.',
        '**Príbeh** - Vysvetlite logiku vašej cesty.',
        '**Dôkazy** - Ukážte, že to myslíte vážne (vzdelanie, projekty).',
        '**Nadšenie** - Vaša energia presvedčí viac ako životopis.',
      ],
      warnings: ['Nekritizujte svoj predchádzajúci odbor', 'Nebuďte defenzívni ohľadom zmeny'],
    },
  ],
}
