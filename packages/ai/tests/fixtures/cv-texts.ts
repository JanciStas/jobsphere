/**
 * Fictional CV texts for parser tests (no real people).
 */

export const SK_CV = `Ján Novák
Bratislava, Slovensko
Email: jan.novak@example.sk | Tel.: +421 905 123 456

Profil
Backend vývojár so zameraním na Java a Kotlin.

Pracovné skúsenosti
03/2019 – súčasnosť   Senior Java vývojár, ESET, spol. s r.o., Bratislava
 - návrh mikroslužieb, Spring Boot, Kafka
09/2016 – 02/2019     Java vývojár, Slovnaft, a.s.

Vzdelanie
2011 – 2016  Ing. – Aplikovaná informatika, Slovenská technická univerzita v Bratislave
2007 – 2011  Gymnázium Jura Hronca, maturita

Zručnosti: Java, Kotlin, Spring Boot, PostgreSQL, Docker, vodičský preukaz sk. B
Jazykové znalosti: slovenčina – materinský jazyk, angličtina – C1, nemčina – A2
Záujmy: turistika, šach`

export const CZ_CV = `Petra Svobodová
Brno | petra.svobodova@example.cz | 777 123 456

Pracovní zkušenosti
červenec 2020 – dosud: Projektová manažerka, Kiwi.com, Brno
leden 2017 – červen 2020: Analytička, Česká spořitelna

Vzdělání
Mgr. – Ekonomie, Masarykova univerzita, 2012–2017

Dovednosti: Jira, Scrum, SQL, Power BI
Jazyky: čeština (rodilá mluvčí), angličtina (plynule)`

export const EN_CV = `JOHN SMITH
London, UK · john.smith@example.com · +44 20 7946 0958
linkedin.com/in/johnsmith-example

EXPERIENCE
Software Engineer — Acme Ltd (Jan 2021 – Present)
Built React and TypeScript dashboards.

EDUCATION
BSc Computer Science, University of Leeds, 2016 – 2020

SKILLS
TypeScript, React, Node.js, AWS`

/** Messy: broken PDF extraction (odd spacing, bullets, duplicated lines, mixed langs). */
export const MESSY_CV = `  M a r t i n   K o v á č   \r\n\r\n\r\n\r\n
kontakt:martin.kovac@example.com    tel:0903/111 222
•••  Skúsenosti / Experience •••
2018-2022 Developer @ Websupport
2018-2022 Developer @ Websupport
skills : php , PHP , Laravel , laravel ,   MySQL
Hobbies: futbal, čítanie
Seite 1 von 2`

/** Scanned / image-only PDF: pdf-parse returns nothing but page markers. */
export const SCANNED_CV = `\n\n  1  \n\n  2 \n`
