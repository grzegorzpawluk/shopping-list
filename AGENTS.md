# Instrukcje dla agentów AI — Lista zakupów

## Źródła prawdy

Przed pracą korzystaj z dokumentów w tej kolejności:
1. `docs/spec.md` — wymagania produktu, model danych i kryteria akceptacji.
2. `docs/plan.md` — decyzje i plan techniczny.
3. `docs/architecture.md` — opis architektury obecnej i docelowej oraz granice odpowiedzialności.
4. `docs/tasks.md` — status i zakres konkretnego zadania.
5. `.github/skills/lista-zakupow-development/SKILL.md` (lub istniejący plik `skill.md`, jeśli Skill jest przechowywany w innym miejscu) — szczegółowy sposób pracy.

Jeśli dokumenty są sprzeczne, nie zgaduj. Zidentyfikuj konflikt i zapytaj użytkownika, jeśli wpływa on na zachowanie aplikacji, dane, bezpieczeństwo lub architekturę. Nie traktuj opisu architektury docelowej jako potwierdzenia, że funkcja już istnieje.

## Zasady realizacji

- Realizuj dokładnie zadanie wskazane przez użytkownika i odpowiednie kryteria akceptacji.
- Przed zmianami przeanalizuj tylko pliki bezpośrednio związane z zadaniem oraz ich rzeczywiste zależności. Nie wykonuj pełnego audytu przy małej poprawce.
- Rozszerzaj istniejące komponenty, hooki, serwisy, repozytoria i testy zamiast tworzyć równoległe mechanizmy.
- Wprowadzaj najmniejszą kompletną zmianę. Nie refaktoryzuj niezwiązanych obszarów i nie dodawaj funkcji „na zapas”.
- Przy małych, jednoznacznych zadaniach wykonuj zmianę bez zbędnego etapu planowania. Przy zmianach przekrojowych, ryzykownych lub wpływających na dane/bezpieczeństwo najpierw przedstaw krótki plan i poczekaj na akceptację.
- Nie wykonuj deployu, zmian w Firebase Console ani operacji na zewnętrznych usługach bez wyraźnego polecenia użytkownika.

## Ochrona danych i funkcji

- Zachowuj działanie mobile-first, PWA, offline i lokalnego przechowywania Dexie/IndexedDB.
- Nie zmieniaj modelu danych, identyfikatorów ani sposobu przechowywania bez uzasadnienia i aktualizacji `docs/spec.md`.
- Nie usuwaj ani nie migruj danych bez jawnej, bezpiecznej ścieżki.
- Nie uznawaj operacji asynchronicznej za udaną przed potwierdzeniem powodzenia.
- Nie osłabiaj testów, walidacji, Firebase Security Rules ani zabezpieczeń, aby uzyskać zielony build.
- Nie dodawaj sekretów do repozytorium. Lokalne zmienne środowiskowe pozostają poza kontrolą wersji.

## Testy i dokumentacja

- Dodaj lub zaktualizuj testy adekwatne do zmiany.
- Uruchom odpowiednie testy oraz dostępne kontrole jakości. Podawaj wyłącznie wyniki faktycznie uzyskane.
- Aktualizuj istniejące dokumenty SDD tylko wtedy, gdy zmieniają się wymagania, zachowanie, kryteria akceptacji, architektura lub istotny przepływ danych.
- Zachowuj istniejące identyfikatory `FR-x` i `T-xx`. Nie twórz duplikatów dokumentacji.
- Zmieniaj status zadania w `docs/tasks.md` dopiero po spełnieniu jego kryteriów, a nie po samym rozpoczęciu implementacji.

## Odpowiedź końcowa

Krótko podaj: co zmieniono, najważniejsze pliki, wykonane testy i ich wyniki oraz informację o aktualizacji SDD. Nie wklejaj całego kodu ani długiego raportu przy małym zadaniu.
