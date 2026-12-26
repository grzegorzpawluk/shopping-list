---
name: lista-zakupow-development
description: "Zasady pracy nad aplikacją Lista zakupów. Używaj przy implementacji funkcji, poprawianiu błędów, refaktoryzacji, testach i aktualizacji SDD w tym repozytorium."
---

# Lista zakupów — zasady pracy

## Cel

Rozwijaj istniejącą aplikację, a nie buduj równoległe rozwiązania. Priorytety: poprawność danych, prostota kodu, wygoda mobilna, niezawodność offline i łatwość utrzymania.

## 1. Dokumentacja i kontekst

- Traktuj `docs/spec.md` jako źródło wymagań, `docs/plan.md` jako źródło decyzji technicznych, `docs/architecture.md` jako opis granic architektury, a `docs/tasks.md` jako źródło statusu i zakresu zadań.
- Przed zadaniem przeczytaj tylko odpowiednie sekcje i pliki bezpośrednio związane z problemem. Nie czytaj ponownie całej dokumentacji przy każdej lokalnej poprawce.
- Sprawdź rzeczywisty kod i testy. Dokumentacja docelowa nie dowodzi, że funkcja została już zaimplementowana.
- Przy sprzeczności między dokumentami a kodem opisz rozbieżność. Jeśli wpływa na dane, bezpieczeństwo, zachowanie lub architekturę, zapytaj przed zmianą.

## 2. Poznaj istniejące rozwiązanie

Przed zmianami:
- Przejrzyj odpowiednie komponenty, hooki, serwisy, repozytoria, typy i testy.
- Odszukaj istniejące rozwiązanie podobnej funkcji i rozszerz je, jeśli to możliwe.
- Ustal rzeczywisty przepływ danych i odpowiedzialności. Nie wnioskuj o architekturze wyłącznie na podstawie nazw plików.
- Nie wykonuj szerokiego audytu całej aplikacji przy małej, lokalnej zmianie.

## 3. Rozszerzaj zamiast dublować

- Korzystaj z istniejących komponentów, hooków, utili, serwisów, repozytoriów, typów i systemów powiadomień.
- Nie twórz drugiej implementacji o tej samej odpowiedzialności.
- Nie duplikuj formularzy, walidacji, logiki zapisu, timerów, obsługi modali ani stylów bez uzasadnienia.
- Wspólny interfejs nie wymaga łączenia odrębnej logiki biznesowej.
- Nie dodawaj zależności, abstrakcji ani warstw architektonicznych, jeśli problem można rozwiązać prościej.
- Nie zmieniaj nazw, struktur danych ani publicznych interfejsów bez potrzeby.
- Usuwaj stary kod dopiero po potwierdzeniu, że nie jest już używany.

## 4. Ochrona funkcji i danych

Traktuj jako istotne obszary projektu:
- React + TypeScript + Vite;
- PWA i obsługa offline;
- Dexie / IndexedDB;
- model produktów i kategorii;
- hosting Cloudflare;
- planowana synchronizacja Firebase / Firestore.

Zasady:
- Nie usuwaj ani nie osłabiaj działania offline.
- Nie zmieniaj warstwy przechowywania ani modelu danych, jeśli zadanie tego nie wymaga.
- Nie wdrażaj przyszłych funkcji Firebase/Firestore, dopóki użytkownik wyraźnie o to nie poprosi.
- Zachowuj identyfikatory i istniejące dane. Migracje wymagają uzasadnienia i bezpiecznej ścieżki.
- Uwzględniaj błędy asynchroniczne, szybkie powtórne kliknięcia, stan ładowania, anulowanie i sprzątanie timerów/listenerów.
- Nie uznawaj operacji za udaną przed potwierdzeniem powodzenia.
- Nie wykonuj deployu ani zmian w Firebase Console bez wyraźnego polecenia.

## 5. UX — mobile first

Aplikacja jest używana głównie na telefonach, często jedną ręką i w sklepie.

Przy zmianach interfejsu:
- sprawdź małe ekrany i obsługę dotykową;
- zadbaj o widoczność kontrolek przy otwartej klawiaturze ekranowej;
- oddziel przewijanie treści formularza od stałych przycisków, jeśli wymaga tego układ;
- unikaj niepotrzebnych animacji i nadmiernie rozbudowanych komunikatów;
- zachowuj spójność z istniejącym designem i nie pogarszaj obsługi desktopowej.

## 6. Dokumentacja SDD

Aktualizuj istniejącą dokumentację, gdy zmieniają się wymagania, zachowanie użytkownika, kryteria akceptacji, architektura lub istotny przepływ danych.

- Najpierw znajdź właściwy dokument i sekcję.
- Nie twórz kopii wymagań ani nowej dokumentacji, jeśli istnieje odpowiednie miejsce.
- Nie zmieniaj dokumentacji niezwiązanej z zadaniem.
- Dokumentacja ma opisywać aktualny stan docelowy, a nie historię każdej zmiany w kodzie.
- Zachowuj identyfikatory FR-x i T-xx.
- Status zadania zmieniaj dopiero po spełnieniu kryteriów akceptacji.

## 7. Sposób implementacji

- Wprowadzaj najmniejszą kompletną zmianę rozwiązującą zgłoszony problem.
- Nie refaktoryzuj niezwiązanych obszarów „przy okazji”.
- Zachowuj styl kodu, nazewnictwo i konwencje projektu.
- Preferuj czytelne rozwiązania nad nadmierną generycznością.
- Nie maskuj błędów pustym `catch`, sztucznym timeoutem ani wymuszonym stanem sukcesu.
- Przy problemach z pamięcią, współbieżnością lub stanem najpierw ustal przyczynę.

### Planowanie a implementacja

- Małe, jednoznaczne zadanie: wykonaj je bez zbędnego etapu planowania.
- Zmiana przekrojowa, ryzykowna, obejmująca dane, bezpieczeństwo, kontrakty lub architekturę: najpierw przedstaw krótki plan plików i ryzyk, a następnie poczekaj na akceptację.
- Jeśli użytkownik wyraźnie prosi wyłącznie o analizę lub plan, nie modyfikuj kodu.

## 8. Testowanie

- Uruchom testy dotyczące zmienionego obszaru.
- Uruchom lint, typecheck i build, jeśli odpowiednie skrypty istnieją i są uzasadnione.
- Dodaj lub zaktualizuj testy nowego zachowania i istotnych przypadków brzegowych.
- Nie osłabiaj ani nie usuwaj testów tylko po to, aby uzyskać zielony wynik.
- Nie twierdź, że test został wykonany, jeśli faktycznie go nie uruchomiono.
- Jeśli testu nie da się wykonać, opisz, co należy sprawdzić ręcznie.

## 9. Komunikacja

Traktuj zadanie użytkownika jako zakres prac, nie zaproszenie do przeprojektowania aplikacji.

- Nie powtarzaj pełnego opisu technologii, architektury, offline i testów w każdym poleceniu.
- Nie dodawaj standardowych zadań niezwiązanych z konkretną zmianą.
- Jeśli użytkownik prosi o prompt, przygotuj krótki prompt: cel, oczekiwane zachowanie, ograniczenia specyficzne dla zadania i kryterium akceptacji.
- Po zakończeniu podaj zwięźle: co zmieniono, najważniejsze pliki, wykonane testy i ich wyniki oraz informację o aktualizacji SDD.

## 10. Domyślna decyzja

Gdy istnieje kilka poprawnych rozwiązań, wybierz najmniejsze i najbardziej zgodne z aktualną architekturą. Pytaj tylko wtedy, gdy brakująca decyzja istotnie wpływa na poprawność, bezpieczeństwo, dane lub zakres prac.
