import type { AcademyContent } from './types'

export const pl: AcademyContent = {
  'cv-basics': [
    {
      title: 'Dlaczego CV jest tak ważne',
      content: [
        'Twoje CV to pierwsze wrażenie, jakie pracodawca o Tobie wyrabia. Rekruter poświęca na przejrzenie jednego CV średnio zaledwie 6-7 sekund. Dlatego kluczowe jest, aby Twoje CV od razu przyciągało uwagę.',
        'Nowoczesne firmy korzystają z systemów ATS (Applicant Tracking Systems) - oprogramowania, które automatycznie filtruje CV. Jeśli Twoje CV nie jest zoptymalizowane, może zostać odrzucone, zanim zobaczy je człowiek.',
      ],
      tips: [
        'Dopasuj CV do każdego stanowiska, na które aplikujesz',
        'Używaj słów kluczowych z ogłoszenia o pracę',
      ],
    },
    {
      title: 'Struktura profesjonalnego CV',
      content: [
        '**Dane kontaktowe** - Imię i nazwisko, telefon, e-mail, LinkedIn, ewentualnie portfolio. Adres nie jest konieczny.',
        '**Podsumowanie zawodowe** - 2-3 zdania podsumowujące Twoje doświadczenie i cele. To najczęściej czytana część!',
        '**Doświadczenie zawodowe** - Chronologicznie, zaczynając od najnowszego. Przy każdym stanowisku podaj mierzalne osiągnięcia.',
        '**Wykształcenie** - Odpowiednie wykształcenie i certyfikaty.',
        '**Umiejętności** - Umiejętności techniczne i miękkie istotne dla stanowiska.',
      ],
      tips: [
        'Używaj czasowników akcji: stworzyłem, wdrożyłem, zwiększyłem, zoptymalizowałem',
        'Mierz osiągnięcia liczbami: „zwiększyłem sprzedaż o 25%”',
      ],
    },
    {
      title: 'Częste błędy, których warto unikać',
      content: [
        '**Zbyt długie CV** - Najlepiej 1-2 strony. Juniorowi wystarczy 1 strona.',
        '**Błędy językowe** - Poproś kogoś o sprawdzenie CV. Błędy wyglądają nieprofesjonalnie.',
        '**Niespójne formatowanie** - Stosuj jednolity styl w całym dokumencie.',
        '**Nieistotne informacje** - Nie pisz o hobby, jeśli nie ma związku ze stanowiskiem.',
        '**Kłamstwo** - Nigdy nie kłam. Na rozmowie kwalifikacyjnej wyjdzie to na jaw.',
      ],
      warnings: [
        'Nie dodawaj zdjęcia, jeśli nie jest to przyjęte w Twoim kraju',
        'Pomiń dane osobowe, takie jak wiek czy stan cywilny',
      ],
    },
    {
      title: 'Optymalizacja pod ATS',
      content: [
        'Systemy ATS skanują CV w poszukiwaniu słów kluczowych. Oto jak to wykorzystać:',
        '**Stosuj proste formatowanie** - Żadnych tabel, grafik ani skomplikowanych układów.',
        '**Standardowe nazwy sekcji** - „Doświadczenie zawodowe”, a nie „Moja droga”.',
        '**Słowa kluczowe** - Używaj tych samych sformułowań co w ogłoszeniu.',
        '**Format pliku** - PDF lub .docx. Nigdy obraz.',
      ],
      tips: [
        'Większość systemów ATS czyta od góry do dołu, od lewej do prawej',
        'Umieść najważniejsze informacje na początku',
      ],
    },
  ],
  'cover-letter': [
    {
      title: 'Dlaczego warto pisać list motywacyjny',
      content: [
        'List motywacyjny to Twoja szansa, by opowiedzieć historię, której CV nie opowie. To miejsce na wyjaśnienie motywacji i pokazanie osobowości.',
        'Choć niektóre firmy nie czytają listów motywacyjnych, te, które to robią, przywiązują do nich dużą wagę. Dobry list motywacyjny może wyróżnić Cię spośród kandydatów o podobnym CV.',
      ],
      tips: ['Zawsze pisz list motywacyjny, chyba że wyraźnie zaznaczono, że nie jest potrzebny'],
    },
    {
      title: 'Struktura listu motywacyjnego',
      content: [
        '**Wstęp (1 akapit)** - Przyciągnij uwagę. Podaj stanowisko i krótki „haczyk” - dlaczego jesteś idealnym kandydatem.',
        '**Rozwinięcie (2-3 akapity)** - Rozwiń 2-3 kluczowe doświadczenia lub osiągnięcia. Połącz je z wymaganiami stanowiska.',
        '**Zakończenie (1 akapit)** - Podsumuj, dlaczego jesteś właściwym wyborem. Wyraź entuzjazm i zakończ wezwaniem do działania.',
      ],
      tips: [
        'Całkowita długość powinna wynosić 250-400 słów',
        'Każdy akapit powinien zawierać jedną główną myśl',
      ],
    },
    {
      title: 'Personalizacja to podstawa',
      content: [
        'Ogólnikowy list motywacyjny jest gorszy niż żaden. Zawsze go personalizuj:',
        '**Zwróć się do konkretnej osoby** - Jeśli nie znasz nazwiska, znajdź je na LinkedIn.',
        '**Wymień firmę z nazwy** - I pokaż, że zrobiłeś research.',
        '**Połącz swoje doświadczenie** - Z konkretnymi wymaganiami z ogłoszenia.',
        '**Okaż entuzjazm** - Dla tej konkretnej firmy i stanowiska.',
      ],
      warnings: [
        'Nigdy nie wysyłaj tego samego listu na kilka stanowisk',
        'Sprawdź, czy zmieniłeś wszystkie nazwy firm',
      ],
    },
    {
      title: 'Technika storytellingu',
      content: [
        'Najlepsze listy motywacyjne opowiadają historię. Zamiast „mam 5 lat doświadczenia” spróbuj:',
        '„Kiedy 5 lat temu zaczynałem w marketingu, moim pierwszym projektem była mała kampania dla lokalnego startupu. Dziś kieruję zespołem, który zarządza budżetami liczonymi w milionach...”',
        'Historia angażuje bardziej niż suche fakty, a rekruterzy ją zapamiętają.',
      ],
      tips: ['Używaj konkretnych przykładów', 'Pokaż przemianę lub rozwój'],
    },
  ],
  'job-search': [
    {
      title: 'Opracuj strategię',
      content: [
        'Szukanie pracy bez strategii to jak szukanie igły w stogu siana. Zacznij od określenia:',
        '**Czego szukasz** - Rodzaj stanowiska, branża, wielkość firmy.',
        '**Gdzie szukasz** - Lokalizacja, możliwość pracy zdalnej.',
        '**Co oferujesz** - Twoje unikalne umiejętności i doświadczenie.',
        '**Jaki masz harmonogram** - Kiedy potrzebujesz nowej pracy?',
      ],
      tips: ['Załóż arkusz do śledzenia swoich aplikacji', 'Wyznacz sobie cele dzienne/tygodniowe'],
    },
    {
      title: 'Gdzie szukać pracy',
      content: [
        '**Portale z ofertami pracy** - LinkedIn, Pracuj.pl, Just Join IT, Indeed. Ustaw powiadomienia.',
        '**Strony firmowe** - Obserwuj zakładki „Kariera” firm, które Cię interesują.',
        '**Networking** - 60-80% stanowisk nigdy nie jest ogłaszanych. Networking jest kluczowy.',
        '**Rekruterzy** - Buduj relacje z rekruterami w swojej branży.',
        '**Media społecznościowe** - LinkedIn, ale także Twitter i grupy na Facebooku.',
      ],
    },
    {
      title: 'Ukryty rynek pracy',
      content: [
        'Większość stanowisk nigdy nie jest publicznie ogłaszana. Jak do nich dotrzeć?',
        '**Rozmowy informacyjne** - Poproś osoby z branży o 20-minutową rozmowę.',
        '**Bezpośredni kontakt** - Napisz do hiring managera, nawet jeśli firma nie prowadzi rekrutacji.',
        '**Sieci absolwentów** - Nawiąż kontakt z absolwentami swojej uczelni.',
        '**Stowarzyszenia zawodowe** - Bądź aktywny w społecznościach branżowych.',
      ],
      tips: [
        'Podczas rozmów informacyjnych nie proś wprost o pracę',
        'Buduj relacje długofalowo, nie tylko wtedy, gdy potrzebujesz pracy',
      ],
    },
    {
      title: 'Organizacja i śledzenie',
      content: [
        'Śledź wszystkie swoje aplikacje w arkuszu lub aplikacji:',
        '**Firma i stanowisko** - Gdzie aplikowałeś.',
        '**Data aplikacji** - Kiedy ją wysłałeś.',
        '**Osoba kontaktowa** - Jeśli znasz rekrutera.',
        '**Status** - Wysłano, zaplanowano rozmowę, odrzucono itp.',
        '**Notatki** - Czego się nauczyłeś, zadania do follow-upu.',
      ],
      tips: [
        'Ustaw przypomnienia o follow-upie po 1-2 tygodniach',
        'Analizuj, które kanały przynoszą najlepsze wyniki',
      ],
    },
  ],
  linkedin: [
    {
      title: 'Optymalizacja profilu',
      content: [
        'Twój profil na LinkedIn to Twoje CV online. Zoptymalizuj każdą sekcję:',
        '**Zdjęcie profilowe** - Profesjonalne zdjęcie z przyjaznym uśmiechem. Profile ze zdjęciem mają nawet 21x więcej wyświetleń.',
        '**Baner** - Wykorzystaj go, aby pokazać swoją dziedzinę lub markę.',
        '**Nagłówek** - Nie tylko „Software Developer”. Dodaj wartość: „Software Developer | Pomagam startupom się skalować”.',
        '**Sekcja Informacje** - 3-5 akapitów o Twoim doświadczeniu, zainteresowaniach i celach. Pisz w pierwszej osobie.',
      ],
      tips: [
        'Używaj słów kluczowych, aby rekruterzy mogli Cię znaleźć',
        'Włącz odznakę „Open to Work”, jeśli aktywnie szukasz pracy',
      ],
    },
    {
      title: 'Budowanie sieci kontaktów',
      content: [
        '**Jakość > ilość** - Nawiązuj kontakty z osobami, z którymi łączy Cię prawdziwa relacja.',
        '**Spersonalizowane zaproszenia** - Zawsze dodaj krótką wiadomość, dlaczego chcesz się połączyć.',
        '**Obserwuj influencerów** - W swojej branży, a także komentuj ich posty.',
        '**Odpowiadaj na wiadomości** - LinkedIn mierzy, jak szybko reagujesz.',
      ],
    },
    {
      title: 'Strategia treści',
      content: [
        'Aktywność na LinkedIn znacząco zwiększa Twoją widoczność:',
        '**Dziel się know-how** - Czego nauczyłeś się w pracy?',
        '**Komentuj** - Przemyślane komentarze sprawiają, że jesteś widoczny.',
        '**Publikuj regularnie** - Co najmniej 1-2 razy w tygodniu.',
        '**Angażuj się** - Reaguj na posty swojej sieci i udostępniaj je.',
      ],
      tips: [
        'Najlepszy czas na publikowanie to poranki w dni robocze',
        'Posty ze zdjęciami mają 2x większy zasięg',
      ],
    },
    {
      title: 'Kontakt z rekruterami',
      content: [
        'Na LinkedIn jest mnóstwo rekruterów. Jak się do nich odezwać:',
        '**Nie czekaj, aż Cię znajdą** - Bądź proaktywny.',
        '**Spersonalizowane wiadomości** - Pokaż, że zapoznałeś się z ich profilem.',
        '**Bądź konkretny** - Czego szukasz i jakie masz doświadczenie.',
        '**Follow-up** - Jeśli nie odpowiedzą, napisz ponownie po tygodniu.',
      ],
      warnings: [
        'Nie wysyłaj ogólnikowych wiadomości typu „Szukam pracy”',
        'Nie bądź natarczywy, jeśli nie odpowiadają',
      ],
    },
  ],
  'interview-prep': [
    {
      title: 'Research przed rozmową',
      content: [
        'Rzetelny research to podstawa sukcesu na rozmowie kwalifikacyjnej:',
        '**O firmie** - Produkty/usługi, historia, wartości, kultura, najnowsze wiadomości.',
        '**O stanowisku** - Dokładnie przeczytaj opis i zidentyfikuj kluczowe wymagania.',
        '**O ludziach** - Profile na LinkedIn osób, z którymi będziesz rozmawiać.',
        '**O branży** - Trendy, konkurencja, wyzwania.',
      ],
      tips: [
        'Przygotuj 3-5 pytań do firmy',
        'Wspomnij podczas rozmowy o czymś konkretnym dotyczącym firmy',
      ],
    },
    {
      title: 'Częste pytania i jak na nie odpowiadać',
      content: [
        '**„Proszę opowiedzieć o sobie”** - 2-minutowy pitch: kim jesteś, co osiągnąłeś, dlaczego tu jesteś.',
        '**„Dlaczego chce Pan/Pani tę pracę?”** - Połącz swoje cele z tym, co oferuje firma.',
        '**„Jakie są Pana/Pani mocne strony?”** - 2-3 istotne umiejętności poparte przykładami.',
        '**„Jakie są Pana/Pani słabe strony?”** - Prawdziwa słabość + co robisz, aby się poprawić.',
        '**„Gdzie widzi się Pan/Pani za 5 lat?”** - Pokaż ambicję, ale też lojalność.',
      ],
    },
    {
      title: 'Metoda STAR',
      content: [
        'W przypadku pytań behawioralnych („Proszę opowiedzieć o sytuacji, w której...”) zastosuj STAR:',
        '**Situation** - Opisz kontekst i tło.',
        '**Task** - Jakie było Twoje zadanie lub odpowiedzialność?',
        '**Action** - Co konkretnie zrobiłeś?',
        '**Result** - Jaki był rezultat? Najlepiej w liczbach.',
      ],
      tips: ['Przygotuj 5-7 historii STAR ze swojej kariery', 'Ćwicz na głos, nie tylko w myślach'],
    },
    {
      title: 'Dzień rozmowy',
      content: [
        '**Przyjdź wcześniej** - 10-15 minut przed rozpoczęciem.',
        '**Strój** - Raczej bardziej formalny. Jeśli nie wiesz, zapytaj rekrutera.',
        '**Mowa ciała** - Pewny uścisk dłoni, kontakt wzrokowy, uśmiech.',
        '**Aktywne słuchanie** - Nie przerywaj, zadawaj pytania doprecyzowujące.',
        '**Notatki** - Robienie notatek podczas rozmowy jest w porządku.',
      ],
      warnings: [
        'Nie pozwól, by rozpraszał Cię telefon - wyłącz go',
        'Nie krytykuj poprzedniego pracodawcy',
      ],
    },
  ],
  'salary-negotiation': [
    {
      title: 'Przygotowanie to podstawa',
      content: [
        'Przed jakimikolwiek negocjacjami odrób pracę domową:',
        '**Research wynagrodzeń** - Glassdoor, wynagrodzenia.pl, LinkedIn Salary, raporty płacowe.',
        '**Poznaj swoją wartość** - Jakie są Twoje unikalne doświadczenia i umiejętności?',
        '**Ustal widełki** - Minimum, ideał, maksimum.',
        '**Weź pod uwagę cały pakiet** - Nie tylko pensję zasadniczą, ale też premie, udziały i benefity.',
      ],
      tips: ['Kto pierwszy poda kwotę, zwykle przegrywa', 'Jeśli jesteś naciskany, podaj widełki'],
    },
    {
      title: 'Kiedy negocjować',
      content: [
        '**Poczekaj na ofertę** - Negocjuj dopiero wtedy, gdy masz oficjalną ofertę.',
        '**Nie przyjmuj od razu pierwszej oferty** - Niemal zawsze jest pole do negocjacji.',
        '**Daj sobie czas** - Można poprosić o 24-48 godzin do namysłu.',
        '**Nie okazuj desperacji** - Nawet jeśli bardzo potrzebujesz tej pracy.',
      ],
    },
    {
      title: 'Techniki negocjacyjne',
      content: [
        '**Kotwicz wysoko** - Jeśli musisz pierwszy podać kwotę, zacznij wyżej.',
        '**Mów „my”** - „Jak możemy zbliżyć się do X?” zamiast „Chcę X”.',
        '**Milczenie jest złotem** - Po przedstawieniu swojej prośby zamilknij. Pozwól drugiej stronie odpowiedzieć.',
        '**Bądź gotów odejść** - To Twoja największa siła negocjacyjna.',
        '**Nastawienie win-win** - Celem nie jest „wygrać”, ale znaleźć rozwiązanie dobre dla obu stron.',
      ],
      tips: [
        'Negocjuj mailowo, jeśli negocjacje ustne nie są Twoją mocną stroną',
        'Miej alternatywy (inne oferty)',
      ],
    },
    {
      title: 'O co jeszcze negocjować',
      content: [
        'Jeśli firma nie może podnieść wynagrodzenia, spróbuj:',
        '**Premia na start** - Jednorazowa premia przy rozpoczęciu pracy.',
        '**Elastyczność** - Praca zdalna, elastyczne godziny pracy.',
        '**Urlop** - Więcej dni wolnych.',
        '**Rozwój** - Kursy, konferencje, certyfikaty.',
        '**Przegląd po 6 miesiącach** - Jeśli nie mogą teraz, to kiedy?',
      ],
    },
  ],
  'personal-brand': [
    {
      title: 'Czym jest marka osobista',
      content: [
        'Twoja marka osobista to to, co ludzie mówią o Tobie, gdy nie ma Cię w pokoju. To połączenie:',
        '**Twoich umiejętności** - W czym jesteś ekspertem?',
        '**Twoich wartości** - Co jest dla Ciebie ważne?',
        '**Twojej historii** - Jak dotarłeś tam, gdzie jesteś?',
        '**Twojego wizerunku** - Jak komunikujesz się na zewnątrz?',
      ],
    },
    {
      title: 'Obecność w sieci',
      content: [
        'W erze cyfrowej ludzie Cię googlują. Co znajdą?',
        '**LinkedIn** - Fundament profesjonalnej obecności.',
        '**Strona osobista/portfolio** - Pokaż swoją pracę.',
        '**GitHub/Dribbble/Behance** - Platforma odpowiednia dla Twojej branży.',
        '**Media społecznościowe** - Spójny, profesjonalny wizerunek.',
        '**Blog/newsletter** - Dziel się swoją wiedzą.',
      ],
      tips: [
        'Wygoogluj samego siebie i popraw problematyczne wyniki',
        'Kup domenę ze swoim imieniem i nazwiskiem',
      ],
    },
    {
      title: 'Thought leadership',
      content: [
        'Stań się autorytetem w swojej branży:',
        '**Pisz artykuły** - Na LinkedIn, Medium lub własnym blogu.',
        '**Występuj publicznie** - Na meetupach, konferencjach, webinarach.',
        '**Ucz innych** - Mentoring, kursy, tutoriale.',
        '**Komentuj bieżące tematy** - Twoja perspektywa na trendy w branży.',
      ],
    },
    {
      title: 'Spójność i autentyczność',
      content: [
        '**Bądź spójny** - Ta sama oprawa wizualna, ton i przekaz na wszystkich platformach.',
        '**Bądź autentyczny** - Nie próbuj być kimś innym. Ludzie wyczują fałsz.',
        '**Bądź cierpliwy** - Budowanie marki trwa miesiące i lata.',
        '**Bądź aktywny** - Regularność jest kluczowa.',
      ],
      warnings: [
        'Nie udostępniaj kontrowersyjnych poglądów politycznych na profilu zawodowym',
        'Trzymaj się z dala od internetowych kłótni',
      ],
    },
  ],
  'career-change': [
    {
      title: 'Czy zmiana kariery jest dla Ciebie?',
      content: [
        'Zanim zaczniesz, zadaj sobie te pytania:',
        '**Dlaczego chcesz zmiany?** - Zmęczenie pracą? Potrzeba czegoś nowego? Powody finansowe?',
        '**Co sprawia Ci przyjemność?** - Jakie zajęcia Cię spełniają?',
        '**Z czego jesteś gotów zrezygnować?** - Czas, pieniądze, status?',
        '**Jaki masz horyzont czasowy?** - Niektóre zmiany trwają latami.',
      ],
      tips: [
        'Wypróbuj nową ścieżkę, zanim zaangażujesz się w pełni',
        'Rozmawiaj z ludźmi, którzy już robią to, co chcesz robić',
      ],
    },
    {
      title: 'Zidentyfikuj umiejętności transferowalne',
      content: [
        'Nawet jeśli zmieniasz branżę, wiele umiejętności można przenieść:',
        '**Umiejętności miękkie** - Komunikacja, przywództwo, rozwiązywanie problemów.',
        '**Umiejętności techniczne** - Excel, prezentacje, analiza danych.',
        '**Wiedza branżowa** - Regulacje, procesy, kontakty.',
        'Zrób inwentaryzację wszystkich swoich umiejętności i wskaż te, które da się przenieść.',
      ],
    },
    {
      title: 'Plan przekwalifikowania',
      content: [
        '**Zidentyfikuj luki** - Czego brakuje Ci do nowej kariery?',
        '**Edukacja** - Kursy, certyfikaty, bootcampy, edukacja formalna.',
        '**Praktyka** - Wolontariat, projekty freelance, staże.',
        '**Projekty poboczne** - Buduj portfolio jeszcze przed zmianą.',
        '**Networking** - Buduj kontakty w nowej branży.',
      ],
      tips: [
        'Zacznij się uczyć równolegle z obecną pracą',
        'Rozważ stopniowe przejście zamiast skoku na głęboką wodę',
      ],
    },
    {
      title: 'Jak przedstawić zmianę',
      content: [
        'Jak wyjaśnić zmianę kariery na rozmowie kwalifikacyjnej:',
        '**Pozytywne ujęcie** - Nie uciekasz OD czegoś, tylko zmierzasz DO czegoś.',
        '**Historia** - Wyjaśnij logikę swojej drogi.',
        '**Dowody** - Pokaż, że traktujesz to poważnie (edukacja, projekty).',
        '**Entuzjazm** - Twoja energia przekona bardziej niż CV.',
      ],
      warnings: [
        'Nie krytykuj swojej dotychczasowej branży',
        'Nie przyjmuj postawy obronnej w kwestii zmiany',
      ],
    },
  ],
}
