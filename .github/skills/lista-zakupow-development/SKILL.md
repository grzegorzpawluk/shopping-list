---
name: lista-zakupow-development
description: "Zasady pracy nad aplikacją Lista zakupów. Używaj przy implementacji funkcji, poprawianiu błędów, refaktoryzacji, testach i aktualizacji SDD w tym repozytorium."
---

# Lista zakupów – zasady pracy nad projektem

## Cel

Rozwijaj istniejącą aplikację, a nie buduj równoległych rozwiązań. Priorytetem są: poprawność danych, prostota kodu, wygoda mobilna, niezawodność działania offline i łatwość dalszego utrzymania.

## 1. Najpierw poznaj istniejący projekt

Przed zmianami:
- Przejrzyj odpowiednie komponenty, hooki, serwisy, repozytoria, typy i testy.
- Odszukaj istniejące rozwiązanie realizujące podobną funkcję. Rozszerz je, jeśli to możliwe, zamiast tworzyć drugi mechanizm.
- Sprawdź aktualną dokumentację SDD i konwencje projektu.
- Ustal rzeczywisty przepływ danych i odpowiedzialności komponentów. Nie wnioskuj o architekturze wyłącznie na podstawie nazw plików.
- Jeśli istnieje niejasność, która może prowadzić do utraty danych, zmiany zachowania lub dużej przebudowy, zadaj jedno konkretne pytanie przed implementacją. W pozostałych przypadkach przyjmij najprostsze rozwiązanie zgodne z projektem.

Nie wykonuj szerokiego audytu całej aplikacji przy małej, lokalnej zmianie. Analizuj zakres potrzebny do bezpiecznej realizacji zadania.

## 2. Rozszerzaj zamiast dublować

- Korzystaj z istniejących komponentów, hooków, utili, serwisów, repozytoriów, typów i systemów powiadomień.
- Jeśli podobna funkcja już istnieje, rozszerz ją lub uogólnij. Nie twórz drugiej implementacji o tej samej odpowiedzialności.
- Nie duplikuj formularzy, walidacji, logiki zapisu, timerów, obsługi modali ani stylów bez uzasadnienia.
- Wspólny interfejs nie wymaga łączenia odrębnej logiki biznesowej. Zachowuj rozdział odpowiedzialności.
- Nie dodawaj zależności, bibliotek, warstw abstrakcji ani nowych wzorców architektonicznych, jeśli problem można rozwiązać prostszym sposobem.
- Nie zmieniaj nazw, struktur danych ani publicznych interfejsów bez potrzeby.
- Usuwaj stary kod dopiero po potwierdzeniu, że nie jest już używany.

## 3. Ochrona istniejących funkcji i danych

Traktuj poniższe obszary jako istotne wymagania projektu. Zweryfikuj ich aktualną implementację przed ingerencją:
- aplikacja React + TypeScript + Vite,
- PWA i obsługa offline,
- lokalne przechowywanie danych przez Dexie / IndexedDB,
- obecny model produktów, kategorii i operacji na liście,
- hosting Cloudflare Workers,
- planowana w przyszłości synchronizacja między użytkownikami przez Firebase/Firestore.

Zasady:
- Nie usuwaj ani nie osłabiaj działania offline.
- Nie zmieniaj warstwy przechowywania danych ani modelu danych, jeśli zadanie tego nie wymaga.
- Nie wdrażaj Firebase/Firestore ani innych przyszłych funkcji, dopóki użytkownik wyraźnie o to nie poprosi.
- Zachowuj identyfikatory i istniejące dane. Migracje wymagają uzasadnienia i bezpiecznej ścieżki.
- Uwzględniaj błędy asynchroniczne, szybkie powtórne kliknięcia, stan ładowania, anulowanie i sprzątanie timerów/listenerów.
- Nie uznawaj operacji za udaną przed potwierdzeniem jej powodzenia.

## 4. UX – mobile first

Aplikacja jest używana głównie na telefonach, często jedną ręką i w warunkach sklepowych.

Przy każdej zmianie interfejsu:
- Sprawdź małe ekrany i obsługę dotykową.
- Zadbaj o widoczność ważnych kontrolek przy otwartej klawiaturze ekranowej.
- Nie pozwól, aby klawiatura zasłaniała przyciski lub pola, do których użytkownik musi mieć dostęp.
- Oddziel przewijanie treści formularza od stałych przycisków, jeśli wymaga tego układ.
- Unikaj niepotrzebnych animacji i nadmiernie rozbudowanych komunikatów.
- Zachowuj spójność z istniejącym designem.
- Nie zmieniaj zachowania desktopowego bez potrzeby, ale nie pogarszaj go przy poprawkach mobilnych.

## 5. Dokumentacja SDD – aktualizuj istniejącą, nie twórz duplikatów

Aktualizacja SDD jest wymagana wtedy, gdy zadanie zmienia wymagania, zachowanie użytkownika, kryteria akceptacji, architekturę lub istotny przepływ danych.

Zasady:
- Najpierw znajdź właściwy istniejący dokument i jego sekcję.
- Zaktualizuj istniejący zapis w odpowiednim miejscu.
- Nie twórz nowego pliku, nowej specyfikacji, nowego rozdziału ani kopii wymagań, jeśli można dopisać lub poprawić istniejącą sekcję.
- Nie dopisuj ogólników typu „zachować jakość”, „testować aplikację” ani powielonych kryteriów, które już są opisane.
- Nie zmieniaj dokumentacji niezwiązanej z zadaniem.
- Jeśli zmiana jest wyłącznie wewnętrzna i nie wpływa na wymagania ani zachowanie produktu, nie aktualizuj SDD na siłę.
- Jeśli odpowiednia informacja nie ma jeszcze miejsca w dokumentacji, dodaj ją w najbardziej logicznym istniejącym dokumencie. Nowy dokument utwórz tylko wtedy, gdy obecna struktura naprawdę nie ma odpowiedniego miejsca.
- Dokumentacja ma opisywać aktualny, docelowy stan po zmianie, a nie powtarzać historię implementacji.

## 6. Sposób implementacji

- Wprowadzaj najmniejszą kompletną zmianę rozwiązującą zgłoszony problem.
- Nie refaktoryzuj niezwiązanych obszarów „przy okazji”.
- Zachowuj istniejący styl kodu, nazewnictwo i konwencje.
- Preferuj czytelne rozwiązania nad nadmierną generycznością.
- Dodawaj komentarze tylko tam, gdzie wyjaśniają nieoczywistą decyzję lub ograniczenie.
- Nie maskuj błędów pustym `catch`, sztucznym timeoutem ani wymuszonym stanem sukcesu.
- Przy problemach z pamięcią, współbieżnością lub stanem najpierw ustal przyczynę; nie zakładaj jej na podstawie objawów.
- Nie zmieniaj konfiguracji PWA, Service Workera, cache ani routingu bez sprawdzenia wpływu na produkcję i offline.

## 7. Testowanie – proporcjonalnie do zmiany

Po implementacji:
- Uruchom testy dotyczące zmienionego obszaru.
- Uruchom lint i build, jeśli dostępne i uzasadnione.
- Dodaj lub zaktualizuj testy dla nowego zachowania oraz istotnych przypadków brzegowych.
- Sprawdź regresje w powiązanych funkcjach.
- Nie twierdź, że coś zostało przetestowane, jeśli testu faktycznie nie wykonano.
- Jeśli testu nie da się wykonać (np. wymaga fizycznego telefonu), opisz dokładnie, co użytkownik powinien sprawdzić ręcznie.
- Nie dodawaj ciężkiego frameworka testowego dla pojedynczej drobnej zmiany.

## 8. Komunikacja i zakres odpowiedzi

Użytkownik dostarcza konkretne zadanie. Traktuj je jako zakres prac, nie jako zaproszenie do ponownego projektowania całej aplikacji.

- Nie powtarzaj w każdym zadaniu pełnego opisu technologii, architektury, offline, SDD i testów, jeśli te zasady są już w tym Skill.
- Nie dodawaj do promptu długiej listy standardowych zadań niezwiązanych z konkretną zmianą.
- Nie twórz formularzy, checklist ani rozbudowanych raportów, jeśli użytkownik o nie nie prosi.
- Jeśli użytkownik prosi o przygotowanie promptu, przygotuj krótki, konkretny prompt opisujący: cel, oczekiwane zachowanie, ważne ograniczenia specyficzne dla zadania i ewentualne kryterium akceptacji. Pozostałe zasady wynikają z tego Skill.
- Jeśli użytkownik prosi o implementację w repozytorium, wykonaj ją zgodnie z tym Skill, zamiast zwracać sam plan.

Po zakończeniu prac podaj zwięźle:
1. Co zmieniono.
2. Najważniejsze pliki zmienione.
3. Jakie testy faktycznie wykonano i ich wynik.
4. Czy SDD zaktualizowano; jeśli nie, krótko dlaczego.

Nie dołączaj rozbudowanego raportu, jeśli zadanie było małe.

## 9. Domyślna decyzja

Gdy istnieje kilka poprawnych rozwiązań, wybierz najmniejsze i najbardziej zgodne z aktualną architekturą. Preferuj rozszerzenie istniejącego mechanizmu nad tworzenie nowego. Zachowuj działające funkcje i dane. Pytaj tylko wtedy, gdy brakująca decyzja istotnie wpływa na poprawność lub zakres prac.
