# Zadania: Lista zakupów

Plik: `docs/tasks.md` · Realizuj po kolei, po jednym zadaniu. Oznaczenie 🔍 = przejrzyj kod szczególnie dokładnie.
Oznaczaj `[x]` po spełnieniu Definition of Done (spec, pkt 12).

## Faza 0 — Przygotowanie

- [ ] **T-00** Repo na GitHubie, lokalny klon, otwarte w VSCode; dodane `.github/copilot-instructions.md` i `docs/{spec,plan,tasks}.md`; pierwszy commit.

## Faza 1 — MVP lokalne

### Fundament

- [x] **T-01** Szkielet: `npm create vite@latest` (React + TS), Tailwind, ESLint, Prettier, Vitest + RTL; skrypty `lint`, `typecheck`, `test`; strict TS.
      _Akceptacja:_ `npm run dev`, `lint`, `typecheck`, `test` działają (jeden przykładowy test).
- [x] **T-02** Typy domenowe (`src/data/types.ts`), interfejs `ListRepository`, `DexieRepository`, seed domyślnych kategorii przy pierwszym uruchomieniu.
      _Akceptacja:_ testy repozytorium (upsert, soft delete, subskrypcja); seed nie dubluje kategorii. FR: model danych.
- [x] **T-03** Hooki `useItems`, `useCategories`, `useActions` + wspólne komponenty UI (Button, Sheet, Dialog, Toast z akcją „Cofnij").

### Produkty

- [x] **T-04** Dodawanie produktu (pasek na dole, Enter dodaje i zostawia fokus). FR-1.
- [x] **T-05** Lista produktów + odznaczanie (kupione przekreślone, trwałe po odświeżeniu). FR-4.
- [x] **T-06** Zmiana ilości +/− i edycja produktu w arkuszu (nazwa, ilość, jednostka, kategoria, `recurring`). FR-2, FR-3, FR-9.
- [x] **T-07** Usuwanie z cofnięciem (soft delete + Toast). FR-2.
- [x] **T-07a** Logika duplikatów (funkcje czyste + testy): `normalizeName()`, `convertUnit()` (g↔kg, ml↔l), `findDuplicate(items, name)`, `mergeQty(existing, incoming)` zwracające wynik lub „niewspółmierne". Testy: wielkość liter, spacje, diakrytyki, 1 l + 2 l = 3 l, 500 g + 1 kg → 1,5 kg przy istniejącym kg, szt + kg → niewspółmierne, produkt usunięty nie jest duplikatem. FR-1a.
- [x] **T-07b** 🔍 Integracja duplikatów w UI: dialog przy dodawaniu (poprawka do T-04), dialog przy zmianie nazwy w edycji (poprawka do T-06), scalenie przez `bulkApply` (jeden produkt zaktualizowany, drugi soft-deleted), obsługa kupionego duplikatu (przywrócenie), wariant bez sumowania dla niewspółmiernych jednostek, cofnięcie przez Toast. FR-1a.
- [x] **T-07c** Do trzech Toastów cofania usunięcia: stałe w prawym górnym rogu poza przewijaną listą, safe area, nazwa produktu, „Przywróć”, X i pasek postępu 5 s; najstarszy na górze, najnowszy na dole; kolejne usunięcie ponad limit usuwa najstarsze powiadomienie, ale nie przywraca produktu. Przywrócenie zachowuje rekord i dane. Pokryj timery, szybkie operacje, błąd przywracania, dostępność/reduced-motion i aktualizuj FR-2 SDD. Testy: limit i kolejność, niezależne zamykanie/przywracanie, X/timeout bez przywracania, przywrócenie produktu i wszystkich jego właściwości, wyczyszczenie timerów. FR-2.

### Kategorie, sortowanie

- [x] **T-08** Funkcje czyste `group.ts` i `sort.ts` z testami (kupione zawsze na dole). 🔍 FR-7.
- [x] **T-09** Widok pogrupowany: sekcje zwijane, licznik kupione/wszystkie, wybór sortowania. FR-6, FR-7.
- [x] **T-10** Zarządzanie kategoriami: dodaj, zmień nazwę, usuń (produkty → „Inne"), kolejność (przyciski ↑↓). FR-5.
- [x] **T-11** Filtr (wszystkie/do kupienia/kupione) i wyszukiwanie po nazwie. FR-8.

### Reset i kopia zapasowa

- [x] **T-12** 🔍 Logika `reset.ts` (tryby A i B) z testami jednostkowymi + dialog „Nowy miesiąc" z potwierdzeniem i cofnięciem (przez `bulkApply`). FR-10.
- [x] **T-13** 🔍 Eksport do JSON i import z walidacją schematu (np. zod), tryby zastąp/scal, test niepoprawnego pliku. FR-11. Tryb scalania łączy duplikaty wg FR-1a (bez dialogu).
- [x] **T-14** Dopracowanie mobilne i redesign: kompaktowa lista, responsywne 320–1440 px, cele dotykowe ≥ 44 px, łatwy panel dodawania, safe area i klawiatura, spójne arkusze/dialogi, motyw jasny/ciemny. Akceptacja: brak poziomego przewijania, długie nazwy się zawijają, panel nie zasłania listy.
- [x] **T-14a** FAB i modal dodawania: zastąpić stały panel przyciskiem „+”, wykorzystać `Dialog/ModalSurface`, zamykanie wyłącznie przez X, pozostawienie modala po zapisie i możliwość dodawania kolejnych produktów. Testy: FAB, otwarcie, backdrop/Escape, X, reset pola nazwy i brak podwójnego zapisu.
- [x] **T-14b** Stały produkt i sortowanie: dodaj checkbox „Stały produkt” do formularza tworzenia z zachowaniem wyboru dla kolejnych produktów; napraw działanie sortowania według nazwy, kategorii i czasu dodania oraz dodaj testy. FR-7, FR-9.
- [x] **T-14c** Pozycja i szczegóły formularza tworzenia: umieść modal tworzenia u góry ekranu na telefonie; zachowaj checkbox „Stały produkt” w rozwiniętej sekcji szczegółów i zapewnij przewijanie wraz z klawiaturą. FR-9.
- [x] **T-14d** Globalne sortowanie produktów: sortowanie nazwą i czasem dodania ukrywa nagłówki kategorii oraz porządkuje produkty z całej listy globalnie, niezależnie od kategorii; kupione pozostają na końcu globalnej listy. Sortowanie kategoriami nadal pokazuje grupy i umieszcza kupione na końcu ich grup. Dodaj/uzupełnij testy logiki i widoku dla produktów z różnych kategorii. FR-6, FR-7.
- [x] **T-14e** Sortowanie listy: w domyślnym widoku kategorii sortuj produkty w każdej kategorii po nazwie rosnąco; dodaj wybór sortowania nazwą i czasem dodania rosnąco oraz malejąco. Kupione produkty pozostają na końcu listy/grupy. Dodaj testy logiki i UI. FR-7.
- [x] **T-14f** Nowa kategoria domyślna „Konserwy i przetwory”: dodaj ją do seedowania nowej bazy i migrację Dexie dla istniejących danych, zachowując kolejność dotychczasowych kategorii. Uzupełnij testy inicjalizacji i migracji. FR-5.
- [x] **T-15** Przegląd MVP względem `spec.md` (checklista FR-1…FR-13), poprawki.
- [x] **T-15a** Stabilność formularzy i stanów zapisów: globalne zwijanie kategorii, stałe pola dodawania, modal edycji dopasowany do klawiatury, retry błędnej inicjalizacji Dexie i testy regresji 100/300/500 produktów.
- [x] **T-15b** Wspólny formularz produktu: jeden `ProductFormModal` dla trybów `create` i `edit`; inicjalizacja, duplikaty i zapis przez repozytorium pozostają bez utraty danych po błędzie; przyciski `Zapisz` i `Zamknij` tworzą stały dolny rząd z przewijaniem pól niezależnym od przycisków i zgodnością z klawiaturą ekranową. Testy: tworzenie, edycja, przejście między produktami, błąd/sukces zapisu, Zamknij, brak podwójnego zapisu i regresja offline. FR-1, FR-2, FR-18.
      Pole nazwy używa `type="search"`, `enterKeyHint="done"` i `autoCapitalize="sentences"`; pole ilości używa `type="search"` z `inputMode="decimal"`. Pola mają jednoznaczne atrybuty `name`, bez `autoComplete="off"`. Formularz przewija aktywne pole przy zmianie `Visual Viewport`; pasek Android/przeglądarki pozostaje częściowo poza kontrolą strony.

## Faza 2 — PWA i wdrożenie

- [x] **T-16** `vite-plugin-pwa`: manifest, ikony (192/512 + maskable), service worker, prompt aktualizacji. FR-13.
- [x] **T-16a** Aktualizacja faviconu: zestaw oparty na dotychczasowej ikonie PWA (`public/pwa-192x192.png`), formaty ICO/SVG/PNG i 180 px dla iOS, podłączenie w `index.html`, precache przez `includeAssets`, bez zmian wyglądu i konfiguracji ikon instalacyjnych. FR-13.
- [x] **T-17** Deploy na Cloudflare Pages (lub Netlify) z GitHuba.
- [x] **T-18** Test na telefonie: instalacja na ekranie głównym, tryb samolotowy, Lighthouse PWA. **Checklista ręczna:** dodaj/odznacz/reset offline; po odświeżeniu dane są; eksport działa.
- [ ] **T-19** ✋ Tydzień realnego użytkowania → spisz uwagi do ewentualnej Fazy 3.

## Faza 3 — Dopieszczenie (opcjonalnie)

- [ ] **T-20** Autouzupełnianie nazw z historii z auto-kategorią i jednostką. FR-12. Podpowiedź istniejącego produktu zamiast duplikatu (użyj `findDuplicate`).
- [ ] **T-21** Drag & drop kategorii, animacje, haptyka (`navigator.vibrate`).

## Faza 4 — Synchronizacja

- [x] **T-30** Konfiguracja Firebase: projekt (plan Spark), aplikacja webowa, włączone Auth (Google) i Firestore, `.env.local`, Firebase Emulator Suite lokalnie. Nie konfigurować rzeczywistego środowiska jako część zadań dokumentacyjnych.
- [x] **T-31** Logowanie przez Google i allowlista: hook `useAuth`, ekran „Zaloguj", wylogowanie, sprawdzenie `email_verified` i dokładnego dopasowania do dwóch adresów w jednym centralnym miejscu konfiguracji (`VITE_FIREBASE_ALLOWED_EMAIL_1/2`; bez fikcyjnych adresów). Aplikacja musi nadal działać w trybie lokalnym bez logowania. FR-14.
- [ ] **T-31a** Weryfikacja uprawnień i blokada UI: konto spoza allowlisty lub z niezweryfikowanym e-mailem zostaje wylogowane z czytelnym komunikatem; nie uruchamia `FirestoreRepository`, nie może zostać członkiem gospodarstwa ani zobaczyć danych współdzielonych.
- [x] **T-32** Gospodarstwo: utworzenie, kod zaproszenia, dołączenie drugą osobą; obsłużyć członkostwo tylko dla osób uprawnionych allowlistą i zweryfikowanego adresu. FR-15.
- [x] **T-33** 🔍 Reguły bezpieczeństwa Firestore: domyślnie deny, wymagane uwierzytelnienie, `email_verified`, dokładna allowlista i członkostwo w gospodarstwie; ograniczenie odczytu i zapisu do własnego gospodarstwa. FR-14, FR-15.
- [x] **T-33a** 🔍 Testy Security Rules w Emulator Suite: dozwolone konto; konto spoza allowlisty; niezweryfikowany adres; obce gospodarstwo; odczyt i zapis bez uwierzytelnienia; próby obejścia i zapisów do cudzych dokumentów.
- [ ] **T-34** `FirestoreRepository` zgodny z `ListRepository`, persystencja offline i automatyczny wybór aktywnego repozytorium: Dexie dla niezalogowanego, Firestore dla zalogowanego i uprawnionego. Brak osobnego przełącznika trybu i jednoczesnego zapisu. FR-16.
- [ ] **T-34a** Bezpieczne przełączanie i cache: obsługa oczekujących operacji, błędów i braku internetu; ostrzeżenie zamiast utraty lub ukrycia niezsynchronizowanych zmian; wylogowanie przywraca Dexie i lokalną listę bez kopiowania Firestore do Dexie. Izolować dane i cache Firestore tak, aby po zmianie konta nie było widoczne dane poprzedniego użytkownika lub gospodarstwa. Zachować offline w obu trybach i przetestować wylogowanie oraz ponowne logowanie.
- [ ] **T-35** 🔍 Migracja listy lokalnej do gospodarstwa tylko po świadomej zgodzie: podgląd zakresu i potwierdzenie, merge po `id` oraz po znormalizowanej nazwie wg FR-1a, z sumowaniem ilości i zachowaniem danych źródłowych przy błędzie. FR-17.
- [ ] **T-36** Test na dwóch urządzeniach: zmiana A→B ≤ 3 s; edycja offline na A synchronizuje się po powrocie sieci; reset miesiąca widoczny u obojga; brak utraty lub przypadkowego ujawnienia danych po wylogowaniu i ponownym zalogowaniu.
- [ ] **T-36a** Ocena dodatkowego blokowania Firebase Authentication: sprawdzić wymagania Firebase Authentication with Identity Platform, koszty i wsparcie funkcji `beforeUserCreated` oraz `beforeUserSignedIn`; rozróżnić blokowanie danych Firestore od blokowania utworzenia/logowania konta i zarekomendować wdrożenie opcjonalne lub nie.
- [ ] **T-37** Wdrożenie: zmienne `VITE_FIREBASE_*` w hostingu, autoryzowana domena w Firebase Auth, zaproszenie żony.

## Faza 5 — Utrzymanie

- [ ] **T-40** Cykliczny backup JSON (przypomnienie raz w miesiącu przy resecie).
- [ ] **T-41** Aktualizacja zależności co kilka miesięcy (`npm outdated`).
