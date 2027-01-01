# Zadania: Lista zakupów

Plik: `docs/tasks.md` · Realizuj po kolei, po jednym zadaniu. Oznaczenie 🔍 = przejrzyj kod szczególnie dokładnie.
Oznaczaj `[x]` wyłącznie po spełnieniu Definition of Done z `docs/spec.md`, pkt 12. Ręczna konfiguracja Firebase Console nie oznacza automatycznie ukończenia zadania implementacyjnego.

## Faza 0 — Przygotowanie

- [ ] **T-00** Repo na GitHubie, lokalny klon, otwarte w VSCode; dodane `.github/copilot-instructions.md` i `docs/{spec,plan,tasks}.md`; pierwszy commit.

## Faza 1 — MVP lokalne

### Fundament

- [x] **T-01** Szkielet: Vite (React + TS), Tailwind, ESLint, Prettier, Vitest + RTL; skrypty `lint`, `typecheck`, `test`; strict TS.
- [x] **T-02** Typy domenowe, `ListRepository`, `DexieRepository`, seed domyślnych kategorii.
- [x] **T-03** Hooki `useItems`, `useCategories`, `useActions` + wspólne komponenty UI.

### Produkty

- [x] **T-04** Dodawanie produktu. FR-1.
- [x] **T-05** Lista produktów i odznaczanie. FR-4.
- [x] **T-06** Zmiana ilości i edycja produktu. FR-2, FR-3, FR-9.
- [x] **T-07** Usuwanie z cofnięciem (soft delete + Toast). FR-2.
- [x] **T-07a** Logika duplikatów: `normalizeName`, `convertUnit`, `findDuplicate`, `mergeQty` i testy. FR-1a.
- [x] **T-07b** Integracja duplikatów w UI: dialog przy dodawaniu i zmianie nazwy, scalenie przez `bulkApply`, obsługa kupionego duplikatu i jednostek niewspółmiernych. FR-1a.
- [x] **T-07c** Pojedynczy Toast cofania usunięcia: stały w prawym górnym rogu, nazwa produktu, „Przywróć”, X i pasek postępu ok. 5 s. Każde nowe usunięcie zastępuje poprzedni Toast; poprzedni produkt pozostaje usunięty. Timer czyszczony przy zamknięciu, przywracaniu, zastąpieniu i odmontowaniu. Testy: zastępowanie, X/timeout, przywracanie, błąd, cleanup timerów, dostępność i reduced-motion. FR-2.

### Kategorie, sortowanie

- [x] **T-08** Funkcje `group.ts` i `sort.ts` z testami. FR-7.
- [x] **T-09** Widok pogrupowany, sekcje zwijane, liczniki i sortowanie. FR-6, FR-7.
- [x] **T-10** Zarządzanie kategoriami. FR-5.
- [x] **T-11** Filtr i wyszukiwanie. FR-8.

### Reset i kopia zapasowa

- [x] **T-12** Logika resetu A/B, dialog i cofnięcie przez `bulkApply`. FR-10.
- [x] **T-13** Eksport JSON i import z walidacją; tryby zastąp/scal. FR-11.
- [x] **T-14** Dopracowanie mobilne i redesign.
- [x] **T-14a** FAB i modal dodawania.
- [x] **T-14b** Stały produkt i sortowanie.
- [x] **T-14c** Pozycja i szczegóły formularza tworzenia.
- [x] **T-14d** Globalne sortowanie produktów.
- [x] **T-14e** Sortowanie listy.
- [x] **T-14f** Nowa kategoria domyślna „Konserwy i przetwory” i migracja Dexie.
- [x] **T-15** Przegląd MVP względem specyfikacji.
- [x] **T-15a** Stabilność formularzy i stanów zapisów.
- [x] **T-15b** Wspólny formularz produktu `ProductFormModal`, obsługa klawiatury, blokada wielokrotnego zapisu i testy.

## Faza 2 — PWA i wdrożenie

- [x] **T-16** `vite-plugin-pwa`: manifest, ikony, service worker, prompt aktualizacji. FR-13.
- [x] **T-16a** Zestaw faviconów i podłączenie w `index.html`.
- [x] **T-17** Deploy na Cloudflare Pages.
- [x] **T-18** Test na telefonie: instalacja, tryb samolotowy, Lighthouse PWA; ręczny test lokalnych danych offline.
- [ ] **T-19** ✋ Tydzień realnego użytkowania → spisz uwagi do ewentualnej Fazy 3.

## Faza 3 — Dopieszczenie (opcjonalnie)

- [ ] **T-20** Autouzupełnianie nazw z historii z auto-kategorią i jednostką. FR-12.
- [ ] **T-21** Drag & drop kategorii, animacje, haptyka.

## Faza 4 — Synchronizacja

### Konfiguracja i bezpieczeństwo

- [x] **T-30** Konfiguracja Firebase: projekt (Spark), aplikacja webowa, Auth (Google), Firestore, `.env.local`, Emulator Suite.
- [x] **T-31** Podstawowe logowanie Google, wylogowanie i hook `useAuth`; tryb lokalny bez logowania. **Uwaga:** nie oznacza to jeszcze kompletnej weryfikacji allowlisty w kliencie. Nie używać `VITE_FIREBASE_ALLOWED_EMAIL_1/2`.
- [x] **T-31a** 🔍 Weryfikacja uprawnień i blokada UI: sprawdzić `email_verified`, allowlistę egzekwowaną przez Rules i członkostwo w gospodarstwie. Konto nieuprawnione nie może aktywować `FirestoreRepository` ani zobaczyć danych współdzielonych. Nie odczytywać bezpośrednio `config/access`, jeśli Rules blokują ten odczyt; wykorzystać dozwolony odczyt własnego `users/{uid}` jako pośrednie potwierdzenie uprawnień. Komunikat o odmowie dostępu pozostaje widoczny po automatycznym wylogowaniu, umożliwia kontynuację lokalną i nie jest używany dla błędów technicznych. Każde logowanie Google pozwala wybrać konto i ponownie weryfikuje pełny dostęp; zmiana konta nie może ujawnić danych poprzedniego gospodarstwa. Usunąć przestarzałe testy/odniesienia do env allowlisty. Test ręczny: wylogować się z aplikacji, rozpocząć logowanie, wybrać inne konto w popupie Google i potwierdzić jego weryfikację; powtórzyć dla konta bez dostępu, potwierdzając komunikat i dalszą pracę lokalną bez danych wspólnej listy. FR-14.
- [ ] **T-32** Model i przepływ gospodarstwa w aplikacji: utworzenie, zaproszenie/dołączenie i członkostwo. **Status pozostaje [ ]**, dopóki kod aplikacji nie realizuje wymaganych przepływów i testów. Ręczne utworzenie dokumentów `households/householdI&G`, `members/{uid}` i `users/{uid}` w Firebase Console jest konfiguracją danych, a nie implementacją T-32. Jeśli kod zaproszeń nie jest już wymagany dla obecnego jednego gospodarstwa, rozważyć formalne zawężenie T-32 do walidacji istniejącego członkostwa i odłożyć zaproszenia jako osobne zadanie. FR-15.
- [x] **T-33** 🔍 Security Rules: domyślnie deny, uwierzytelnienie, `email_verified`, allowlista `config/access.allowedEmails`, członkostwo i izolacja gospodarstwa.
- [x] **T-33a** 🔍 Testy Security Rules w Emulator Suite: dozwolone konta, niedozwolone, niezweryfikowane, obce gospodarstwo, brak auth i próby obejścia. Aktualny zestaw testów emulatorowych przechodzi.

### Repozytorium Firestore

- [x] **T-34** 🔍 `FirestoreRepository` i wspólna warstwa subskrypcji:
  - Zaimplementować `FirestoreRepository` zgodny z aktualnym `ListRepository`, po wcześniejszym audycie istniejących typów i metod.
  - Ścieżki danych: `households/{householdId}/products/{productId}` i `households/{householdId}/categories/{categoryId}`.
  - Jeden produkt/kategoria = jeden dokument; ID dokumentu jest ID modelu. Produkty mają UUID klienta; kategorie domyślne mają deterministyczne ID.
  - Mapować Firestore `Timestamp` ↔ Unix ms w modelu TypeScript.
  - Implementować realtime przez `onSnapshot`, poprawny cleanup subskrypcji i obsługę błędów.
  - **Koniecznie naprawić lukę obserwacji:** aktualny `useRepositoryQuery` używa Dexie `useLiveQuery`, więc nie obserwuje Firestore. Zastąpić/rozszerzyć warstwę hooków tak, aby `useItems` i `useCategories` korzystały z abstrakcyjnych `subscribeItems` / `subscribeCategories`. Zachować testowalność i wstrzykiwanie repozytorium.
  - Zapisywać zmieniane pola częściowo. Dla `checked` lub `qty` nie nadpisywać bez potrzeby całego dokumentu.
  - Zaimplementować `getItems`, `getCategories`, `upsert*`, `softDelete*` i `bulkApply` z semantyką zgodną z Dexie.
  - Automatycznie wybierać Dexie dla niezalogowanego użytkownika, Firestore tylko dla uwierzytelnionego, zweryfikowanego, dozwolonego członka gospodarstwa. Bez osobnego przełącznika i bez dual-write.
  - Zainicjalizować domyślne kategorie w gospodarstwie tylko wtedy, gdy brakuje kategorii; używać deterministycznych ID i operacji idempotentnej, odpornej na równoczesny start dwóch urządzeń.
  - Nie migrować automatycznie produktów z Dexie. Migracja jest osobnym T-35.
  - Testy: kontrakt repozytorium, mapowanie Timestamp, realtime, cleanup, błędy, częściowe aktualizacje, idempotentny seed kategorii i wybór repozytorium.
  - Nie implementować w tym zadaniu pełnego procesu migracji ani nie deklarować rozwiązania problemu cache/oczekujących zapisów — to T-34a/T-35.
  - FR-14, FR-16, FR-19, FR-21.

- [x] **T-34a** 🔍 Bezpieczne przełączanie, offline i cache:
  - Weryfikacja nowej sesji używa odczytów serwerowych `getDocFromServer`; cache nie potwierdza członkostwa.
  - Przed wylogowaniem repozytorium czeka na zakończenie trwających operacji (w tym wszystkich porcji `bulkApply`), a `waitForPendingWrites()` potwierdza kolejkę SDK. Offline można anulować oczekiwanie; błąd synchronizacji nie wylogowuje użytkownika.
  - Zmiana auth/gospodarstwa odpina poprzednie subskrypcje, a query hook nie pokazuje danych przypisanych do poprzedniego repozytorium.
  - Aplikacja nie włącza trwałego cache IndexedDB; nie używa `clearIndexedDbPersistence()` ani `terminate()`. Szczegóły ograniczeń i decyzji są w `docs/plan.md` oraz `docs/architecture.md`.
  - Testy: oczekujące zapisy i anulowanie offline, błąd sieci, wylogowanie/ponowne logowanie, zmiana użytkownika, zmiana gospodarstwa i brak wycieku poprzednich danych. FR-14, FR-16.

### Konflikty i duplikaty

- [x] **T-34b** 🔍 Strategia konfliktów i duplikatów między urządzeniami:
  - Wprowadzić LWW dla konkurencyjnych zmian tego samego pola.
  - Zwykłe edycje używają częściowych `updateItem` / `updateItems`; różne pola nie nadpisują się wzajemnie.
  - `updatedAt` w Firestore pochodzi z `serverTimestamp()`; dla tego samego pola wygrywa zapis ostatni zatwierdzony przez serwer. Kolejność między klientami offline nie jest globalnie arbitralna.
  - Nie dodawać blokad edycji, rewizji ani historii zmian.
  - Po synchronizacji wykrywać aktywne duplikaty przez `normalizeName`.
  - Wyświetlać propozycję scalenia; nie scalać automatycznie w tle.
  - Propozycja pokazuje zachowywany najstarszy dokument (`createdAt`, potem ID); potwierdzone scalenie aktywnych duplikatów jest transakcyjne, zachowuje ten dokument i soft-deletes drugi. Ilości przelicza przez `mergeQty`, niewspółmierne jednostki pozostawia osobno.
  - Testy dwóch klientów/emulatora obejmują różne pola, to samo pole, równoległe dodanie tej samej nazwy, propozycję, pozostawienie osobno, zatwierdzenie i retry. FR-19, FR-20.

### Migracja i operacje wsadowe

- [ ] **T-35** 🔍 Migracja Dexie → gospodarstwo wyłącznie po świadomej zgodzie:
  - Przed migracją pokazać podsumowanie produktów i kategorii, w tym rekordów soft-deleted.
  - Migrować kategorie i produkty do `products` / `categories`; zachować dane źródłowe Dexie.
  - Merge po ID, a następnie po znormalizowanej nazwie zgodnie z FR-1a i FR-19.
  - Migracja musi być idempotentna i wznawialna. Po awarii ponowienie nie może tworzyć kopii ani ponownie sumować ilości dla już zapisanych rekordów.
  - Zaprojektować checkpoint/postęp lub deterministyczne identyfikatory operacji. Zapisywać postęp po zatwierdzeniu każdej porcji.
  - Dzielić migrację na partie; **żaden Firestore WriteBatch nie może przekroczyć 500 zapisów**. Przyjąć mniejszy limit roboczy, np. 400–450, z marginesem na operacje pomocnicze.
  - Obsłużyć błąd w środku migracji, wznowienie, raport liczby sukcesów/pominięć/błędów i zachowanie danych źródłowych.
  - Nie zakładać atomowości całej migracji, jeśli wymaga wielu batchy.
  - Testy: >500 zapisów, granice batcha, błąd po kilku porcjach, wznowienie, ponowienie bez podwójnego sumowania, pusta baza, soft delete i duplikaty. FR-17, FR-18, FR-21.

- [ ] **T-35a** 🔍 Limity i operacje zbiorcze Firestore:
  - Audyt `bulkApply`, resetu, importu, usuwania kategorii i scalania pod kątem liczby zapisów.
  - Dzielić operacje większe niż bezpieczny limit na porcje; nie przekraczać 500 zapisów w pojedynczym batchu.
  - Jeśli operacja obejmuje wiele batchy, jasno opisać brak globalnej atomowości i zapewnić checkpoint/wznowienie lub bezpieczną kompensację.
  - Nie wykonywać nieograniczonej równoległości; kontrolować retry i błędy.
  - Testy 499/500/501 operacji oraz większych zestawów, w tym dodatkowych zapisów kategorii i soft delete. FR-18.

### Testy i wdrożenie

- [ ] **T-36** Test na dwóch urządzeniach: zmiana A→B ≤ 3 s online; offline synchronizuje się po powrocie sieci; reset widoczny u obojga; brak utraty i ujawnienia danych po wylogowaniu.
- [ ] **T-36a** Ocena Firebase Authentication with Identity Platform i Blocking Functions `beforeUserCreated` / `beforeUserSignedIn`: wymagania, koszty, korzyści; rekomendacja wdrożenia lub rezygnacji.
- [ ] **T-37** Wdrożenie: wymagane `VITE_FIREBASE_*` w hostingu, autoryzowana domena Firebase Auth, sprawdzenie produkcyjnych Rules i zaproszenie/aktywacja drugiego członka. Nie dodawać `VITE_FIREBASE_ALLOWED_EMAIL_1/2`.
- [ ] **T-42** Status synchronizacji w nagłówku:
  - Pokazywać „Tryb lokalny” dla aktywnego Dexie; dla Firestore pokazywać „Zsynchronizowano” dopiero po serwerowych snapshotach produktów i kategorii bez oczekujących zapisów.
  - Rozróżniać początkową synchronizację i oczekujące zmiany; szczegóły pokazują tryb, ostatnie potwierdzenie, pending changes i wyjaśnienie.
  - Agregować metadane istniejących listenerów; nie dodawać listenerów/pollingu i nie uznawać `navigator.onLine` ani `fromCache` za dowód braku połączenia.
  - Testy: lokalny tryb, oba snapshoty, cache, pending writes w obu kolekcjach, powrót do potwierdzenia, zmiana auth/repozytorium i cleanup. Ręcznie sprawdzić dwa urządzenia oraz pracę offline i po ponownym połączeniu. Do czasu dostępności wiarygodnego sygnału Firestore stan offline pozostaje niepotwierdzonym stanem synchronizacji; nie pokazywać czerwonego „Brak połączenia” na podstawie domysłów.

## Faza 5 — Utrzymanie

- [ ] **T-40** Cykliczny backup JSON (przypomnienie raz w miesiącu przy resecie).
- [ ] **T-41** Aktualizacja zależności co kilka miesięcy (`npm outdated`).

## Uwagi do statusów

- T-30, T-31 (podstawowe logowanie), T-33 i T-33a pozostają oznaczone jako wykonane na podstawie dotychczasowego stanu projektu.
- T-31a pozostaje otwarte, ponieważ weryfikacja allowlisty/membership w kliencie wymaga potwierdzenia w kodzie.
- T-32 jest otwarte: ręczne utworzenie dokumentów gospodarstwa w Firebase Console nie realizuje ekranów ani przepływów aplikacji.
- T-34 nie może być uznane za ukończone samym dodaniem klasy repozytorium; wymagane jest działające realtime w hookach.
- T-34b jest osobnym zadaniem, aby decyzje LWW i scalania duplikatów miały własne testy.
- T-35/T-35a muszą uwzględniać częściowe sukcesy i limit 500 zapisów na pojedynczy batch.
