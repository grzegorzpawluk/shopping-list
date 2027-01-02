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
  - **Wynik audytu offline:** częściowa implementacja agreguje snapshot metadata i oczekujące zapisy, ale nie rozpoznaje stanu `offline`, nie obsługuje `online`/`offline` ani nie utrzymuje osobnego stanu internet/network hint. `navigator.onLine` występuje tylko przy logowaniu. Brak implementacji może powodować etykiety „Zsynchronizowano”, „Synchronizowanie…” lub „Oczekujące zmiany” mimo utraty sieci.
  - Dodać jawny stan pochodzący z przeglądarkowych zdarzeń `online`/`offline`, przy zachowaniu zasady: stan offline ma pierwszeństwo nad synchronized/synchronizing. `navigator.onLine` pozostaje tylko hintem, nie dowodem, że Firebase działa. Uzupełnić rozpoznanie online z internetem, ale niedostępnym Firebase: stan synchronizacji/pending/error zgodnie z istniejącą metadanychą architekturą, bez dodatkowego listenera/pollingu.
  - Lista modułów: `src/features/sync/useSyncStatus.ts`, `SyncStatusIndicator.tsx`, `src/lib/strings.ts` oraz testy `useSyncStatus.test.tsx`.

## Faza 6 — Konflikty, duplikaty i walidacja

Zależności: T-43 i T-44 są niezależne; T-46 zależy od T-45; T-47 zależy od T-45 i T-46.

- [x] **T-43** Ulepszona detekcja duplikatów produktu:
  - Zaimplementować dwustopniową detekcję: deterministyczną normalizację nazwy (trim, spacje, Unicode, diakrytyki, emoji/dekoracje) oraz lokalną, tanią podobieństwo nazw.
  - Nie traktować podobieństwa jako rozstrzygnięcia ani automatycznie usuwać dodatkowych informacji.
  - Zachować oryginalną nazwę i zawsze proponować wybór „użyj istniejącego” albo „dodaj osobno”.
  - Uwzględnić offline, dokładne dopasowanie po normalizacji, podobne nazwy (`masło jeśli na promocji`) i brak fałszywego dopasowania dla różnych produktów.
  - Rozszerzyć logikę i testy istniejącego `normalizeName`/`findDuplicate`; nie zmieniać modelu danych ani konkurencyjnych zapisów tworzenia.
  - FR-1a, FR-20.

- [x] **T-44** Ulepszona inline validation formularza produktu:
  - Przejrzeć i rozszerzyć wspólne `ProductFormModal` oraz wszystkie związane formularze tworzenia i edycji, bez równoległej implementacji walidacji.
  - Puste pola nazwy i niepoprawną ilość oznaczać czerwonym borderem i krótkim komunikatem bezpośrednio pod polem.
  - Dla nazwy użyć `Podaj nazwę produktu.`, dla ilości `Podaj prawidłową ilość.`
  - Pokazywać wiele błędów jednocześnie, ustawiać `aria-invalid` i `aria-describedby`, czyścić/aktualizować błąd przy korekcie pola.
  - Dopracować spacing i przewijanie przy otwartej klawiaturze, zachowując stały footer i bez ukrywania błędów.
  - Testy wielokrotnych błędów, korekty pól, dostępności i zachowania valid save.
  - FR-18, FR-22.

- [x] **T-45** Kontrola rewizji i wykrywanie konfliktów edycji produktu:
  - Zaprojektować i zaimplementować rewizję kompletnego dokumentu produktu oraz bazową rewizję przechwyconą przy rozpoczęciu edycji.
  - Każdy konkurencyjny zapis tego samego produktu — nawet różnych pól — musi być atomowo porównany z serwerową wersją i utworzyć konflikt przy `revision` mismatch.
  - Użyć Firestore transaction lub równoważnego atomowego mechanizmu; zwykłe porównanie po stronie klienta i następny ordinary write jest niedozwolone.
  - Zwiększać rewizję tylko po zaakceptowanym atomowym zapisie i chronić stale write przed zastąpieniem nowszej wersji.
  - Zaplanować kompatybilność istniejących dokumentów bez rewizji, migrację/reseed wersji i relację tworzenia, edycji, usuwania oraz aktualnych API repozytorium.
  - Uwzględnić Security Rules i zachować lokalny repozytorium Dexie bez dual-write.
  - Nie implementować UI konfliktu ani trwałego outboxu w tym zadaniu.
  - FR-19, FR-20.

- [x] **T-46** Offline pending changes i konfliktowo-bezpieczna synchronizacja:
  - Zależy od T-45.
  - Zaprojektować trwałą kolejkę/outbox Dexie/IndexedDB, jeśli audyt SDK potwierdzi, że SDK offline nie gwarantuje wymaganej kontroli rewizji po reload i reconnect.
  - Rejestrować bazową rewizję, zamierzone zmiany produktu, kolejność, status i identyfikator operacji; zapewnić retry bez powtórzenia skutków.
  - Zachować lokalną i serwerową wersję po konflikcie; nie odrzucać ich automatycznie.
  - Obsłużyć reload, wiele edycji tego samego produktu, partial failure, zmianę logout/account/household i izolację danych.
  - Nie dopuścić, aby stale pending edit ominął atomową rewalidację rewizji ani dual-write.
  - Testy offline, reconnect, reload, retry, account switch i multiple pending edits.
  - FR-16, FR-16a, FR-19.
  - **Wynik audytu zakresu:** outbox obecnie istnieje i obejmuje operacje aktualizacji oraz soft delete, ale nie obejmuje tworzenia produktów ani części innych operacji produktowych. Nie należy tego zadania traktować jako potwierdzenia pełnej trwałości wszystkich operacji offline.

- [x] **T-47** UI rozwiązywania konfliktów produktu:
  - Zależy od T-45 i T-46.
  - Pokazywać czytelną informację o konflikcie, aktualną wersję serwerową, oczekującą wersję użytkownika i różnice pól.
  - Oferować „Keep current server version”, „Apply my version” oraz ręczne połączenie wartości.
  - Każdy zapis ponownie sprawdza najnowszą rewizję atomowo i nigdy nie usuwa pending/local bez jawnej decyzji.
  - Obsłużyć wiele konfliktów czytelnie na telefonie i nie blokować niezwiązanych operacji.
  - Nie ujawniać surowych błędów Firebase; użyć spójnego mobile UI.
  - FR-23.

- [x] **T-46a** 🔍 Dokończenie trwałych operacji offline i natychmiastowego UI:
  - Zależy od T-45 i T-46.
  - **Potwierdzona luka:** `FirestoreRepository.upsertItem()` wykonuje `runTransaction` bezpośrednio i nie zapisuje tworzenia w `PendingItemOutbox`; transakcja może czekać na serwer lub zawiesić modal podczas utraty połączenia. `updateItem` i `softDeleteItem` używają outboxa, ale tworzenie jest poza obecnym mechanizmem trwałej kolejki.
  - **Potwierdzone ryzyko:** aktualizacje offline mogą być enqueue'owane wielokrotnie z identyczną bazową rewizją. Przy kolejności ponawiania należy składać lokalne zmiany tego samego produktu albo wykrywać konflikt w sposób jednoznaczny, nie zgadywać kolejnego expected revision ani nie nadpisywać serwera. Pierwsza operacja nie może sprawić, że późniejsza lokalna edycja tego samego urządzenia zostanie błędnie potraktowana jako obcy konflikt, ale również nie może przyjąć stalej rewizji po wersji innego użytkownika.
  - Każda operacja offline ma stabilny UUID, typ, account/household, bazę i zamierzone zmiany, kolejność oraz status. Kolejka jest trwała w Dexie/IndexedDB i może przetrwać reload oraz restart aplikacji.
  - Zapis tworzenia, edycji i soft delete nie może czekać na potwierdzenie Firestore: lokalna treść jest utrwalona i UI pokazuje ją natychmiast. Modal zamyka się dopiero po sukcesie lokalnej transakcji.
  - Synchronizacja działa tylko w tle; dla tworzenia/retries generować deterministyczny identyfikator produktu i ponowienie nie może tworzyć duplikatu.
  - Deweloperskie oczekiwane zmiany są wykonywane sekwencyjnie, a błędy nieusunięcia/retries pozostają dostępne. Konflikt rejestruje serwerową i lokalną wersję oraz nie usuwa jej bez jawnej decyzji.
  - Zakres modułów: `src/data/pendingItemOutbox.ts`, `src/data/firestoreRepository.ts`, `src/data/db.ts`, `src/features/items/ProductFormModal.tsx`, `src/features/items/ItemList.tsx`, `src/features/useRepositoryQuery.ts` oraz odpowiednie testy.
  - Kryteria akceptacji: kilka tworzeń/edycji/soft delete offline, ponowienie po reload i reconnect, brak utraty zmian i brak ponownego tworzenia, wiele edycji tego samego produktu i oddzielenie lokalnego ciągu edycji od konfliktu ze zdalną wersją.
  - Testy: Dexie outbox create/update/delete, modal create/edit, reload, reconnect, partial failure, retry, account/household switch, stale remote conflict i no resurrection.
  - FR-16, FR-16a, FR-18, FR-19.

- [ ] **T-48** 🔍 Jednolita i czysta prezentacja sortowania zakupionych produktów:
  - Zależy od T-46a tylko dla testów end-to-end offline; sama implementacja sortowania jest niezależna.
  - **Wynik audytu:** obecna funkcja `src/lib/sort.ts` kopiuje tablicę przed sortowaniem i sortuje po `checked`, bez mutacji produktów. Nie znaleziono zapisu do repozytorium z `setSortMode`; zmiana trybu sortowania nie zmienia pól i nie wywołuje osobnej aktualizacji Firestore/Dexie.
  - **Hipoteza/pozostała weryfikacja:** obserwowane resetowanie `isPurchased` offline może wynikać ze starego/niepoprawnego stanu repozytorium lub koordynacji wielu edycji, nie z samego sortowania. Przeprowadzić testy na żywych snapshotach offline i po reconnect.
  - Zachować wszystkie pola modelu; używać tylko pola `checked`, bez duplikatu statusu.
  - Kupione zawsze na dole całej listy lub swojej kategorii dla wszystkich trybów sortowania.
  - Lista trybów sortowania i sortowanie nazwami/czasem nie mogą generować zapisów ani zmieniać `checked`, `qty`, `deletedAt` lub `revision`.
  - Kryteria: identyczna kolejność dla danych Dexie i Firestore; sort nie mutuje wejścia ani obiektów; toggle purchased natychmiast przenosi produkt; zmiana trybu sortowania nie tworzy pending changes.
  - Testy: `src/lib/sort.test.ts` oraz komponentowe testy `ItemList` offline/local i shared snapshot.
  - FR-7, FR-16, FR-18.

- [ ] **T-49** 🔍 Testy regresji scenariuszy offline i reconnect:
  - Zależy od T-46a, T-42, T-48 i T-51–T-54.
  - Dodać testy emulatorowe/komponentowe dla tworzenia kilku produktów offline, wielokrotnych edycji, soft delete, reload, reconnect i ponowienia wszystkich operacji.
  - Testować konflikt z edycją drugiego użytkownika, zachowanie obu wersji i jawną decyzję UI.
  - Testować sortowanie zakupionych, zmianę trybu bez zapisów i zgodność local/shared.
  - Testować przejścia offline/online, pending offline, niedostępne Firebase mimo online i powrót do synchronized.
  - Dodać testy offline startup z trwałą sesją Auth, opóźnionej weryfikacji, braku retry, powrotu sieci, definitywnej odmowy i zmiany account/household.
  - Pełny PWA restart: User A otwiera shared listę online, potwierdzony snapshot jest zapisany, PWA zamykana i uruchamiana offline, tworzy i edytuje produkty, ponownie zamykana i uruchamiana offline, ten sam snapshot i pending changes są odtwarzane, sieć wraca i autoryzacja udaje się, pending operations synchronizują bez utraty/deduplicacji/resurrection, finalny stan jest zgodny na drugim urządzeniu.
  - Dodatkowy wariant: po accumulation offline operations następuje wznowienie sieci i definitywna odmowa; snapshot jest zablokowany na warstwie danych, operations nie są transmitowane i pozostają izolowane od personal/local data.
  - Wspierać istniejące Vitest/RTL i Emulator Suite; nie dodawać nowych zależności bez uzasadnienia.

- [x] **T-50** 🔍 Audyt offline startup, authentication recovery i repository switching:
  - Potwierdzić pełny startup, restaurację Auth, weryfikację dostępu, wybór repozytorium, network recovery i wpływ na outbox.
  - Rozróżnić `initializing`, trwałą sesję Auth, `authorization-pending`, `unauthorized`, Dexie i Firestore.
  - Potwierdzić, że błąd `unavailable` w serwerowej weryfikacji nie jest definitywną odmową i że brak zdarzeń `online` nie uruchamia retry.
  - Audyt obejmuje dokumentację `spec.md`, `architecture.md`, `plan.md` i `tasks.md`; nie zmienia implementacji ani testów.
  - Kryteria: opis potwierdzonego startup sequence, root cause, izolacji danych, ryzyk, brakującej coverage i docelowej architektury; wynik udokumentowany w SDD.

- [x] **T-51** Auth recovery i serwerowa reautoryzacja po reconnect:
  - Zależy od T-50 i T-31a.
  - Wprowadzić osobne stany trwałej sesji, `authorization-pending`, błędu technicznego i definitywnej odmowy.
  - Po zdarzeniu `online` lub trwałym błędzie sieci ponawiać serwerową weryfikację `users/{uid}` i członkostwa przez `getDocFromServer`.
  - Dopiero po potwierdzeniu uprawnień przełączać na `FirestoreRepository` dla aktualnego account/household; blokować stare subskrypcje i opóźnione wyniki.
  - Włączyć lokalne odczyty/writes matching shared snapshot i household outbox przed serwerową autoryzacją.
  - Nie aktywować remote `FirestoreRepository`, listenerów ani transmitowania outboxa przed serwerowym potwierdzeniem.
  - Lokalny shared snapshot i pending operations mogą być przywrócone i edytowane podczas `authorization-pending`; ich dostępność nie aktywuje remote auth/sync.
  - Zachować komunikat o braku dostępu dla definitywnych deny i nie pokazywać go dla błędów technicznych.
  - Nie używać `navigator.onLine` jako dowodu dostępności Firebase ani `fromCache` jako dowodu autoryzacji.
  - Kryteria: offline start przywraca trwałą Firebase identity i matching snapshot; reconnect ponawia weryfikację bez odświeżania; authorized → remote shared; unauthorized → brak shared access; technical failure → authorization-pending ze snapshotem i lokalnym outboxem; stale async result nie może nadpisać account/household.
  - Testy: `useAuth`, `useActiveRepository`, `useRepositoryQuery`, race account/household, technical/unavailable, permission-denied i manualny restart PWA.

- [x] **T-52** Persistent shared snapshot gospodarstwa w Dexie:
  - Zależy od T-51 i od osobnego audytu/migracji schematu Dexie.
  - Dodać dedykowany account/household-scoped snapshot produktów i kategorii, oddzielony od personalnego `DexieRepository`.
  - Zapisywać snapshot wyłącznie po potwierdzonych serwerowych snapshotach Firestore i zachować `accountId`, `householdId`, `lastConfirmedAt` oraz stale status.
  - Traktować snapshot jako immutable confirmed base; nigdy nie nadpisywać go offline operationami.
  - Household-scoped outbox i snapshot pozostają lokalnie dostępne podczas authorization-pending i odtwarzają się po PWA restart.
  - Widok listy musi być deterministyczną projekcją `snapshot + matching pending operations`, z osobno identyfikowalnymi operations.
  - Po acknowledged synchronization umożliwić aktualizację snapshotu ze state serwera i usunięcie zakończonych operations; zachować konflikty rewizji.
  - Przy restarcie PWA odtwarzać tylko matching snapshot; bez matching snapshotu nie inventować danych shared.
  - Widok offline rzutuje snapshot z outboxem dla dokładnego account/household i nie ukrywa pending operations stale server data.
  - Nie kopiować osobnej listy Dexie do snapshotu ani do Firestore.
  - Kryteria: PWA restart odtwarza shared snapshot, switch/ logout nie ujawnia starego snapshotu, snapshot nie jest personal listą i pending changes są widoczne nad snapshotem.
  - Testy: schema/migration, restart, account switch, household switch, brak snapshotu, snapshot stale, outbox projection.

- [ ] **T-53** Gating outboxa i synchronizacja po reautoryzacji:
  - Zależy od T-51, T-52, T-45 i T-46.
  - Retry outboxa uruchamiać wyłącznie po successful server-side authorization i aktywnym matching household.
  - Wznowić synchronize po autoryzacji; reconcile server state ze immutable snapshotem i pending operations bez rebasing stale ani automatycznego merge'u stale.
  - Po acknowledged synchronization zaktualizować confirmed snapshot ze serwerowego state i usunąć odpowiednie pending operations.
  - Zachować create/edit/soft-delete, create→edit, create→delete, edit→delete, wiele edycji i deterministic operation IDs.
  - Po definitywnej odmowie zatrzymać wysyłkę, preserve outbox i uniemożliwić dalsze shared access.
  - Kryteria: nie wysłano pending operations przed autoryzacją, retry po reconnect, partial failure/restart i no resurrection zachowują protected behavior.
  - Testy: Emulator Suite/RTL dla reconnect, conflicts, reload, retry, account switch i dwóch urządzeń.

- [ ] **T-54** Izolacja cached shared data i regresje offline:
  - Zależy od T-51, T-52 i T-53.
  - Zdefiniować cleanup i block policy dla logout, account switch, household switch i revoked access.
  - Odmiana technical/network failure: matching shared snapshot i outbox pozostają dostępne lokalnie, transmisja jest zablokowana i authorization verification jest retryowana.
  - Odmiana definitywnej serwerowej deny: zablokować snapshot na warstwie danych, nie transmitować żadnej pending operation i pozostawić operation izolowane od personal local data.
  - Jedno konto nie może odczytać ani wysłać snapshotu/outboxa poprzedniego account/household.
  - Ujawnić, że w czasie offline nie można wykryć odwołania allowlisty lub członkostwa; dopiero serwerowa reautoryzacja może odkryć definitywny deny.
  - Zapobiec late async data, leak starych subscriptions i pokazaniu snapshotu poprzedniego account/household.
  - Zachować osobny personal Dexie oraz shared snapshot/outbox bez automatycznej migracji.
  - Kryteria: User A logout/User B login nie przełącza snapshotu ani outboxa; revoked access nie synchronizuje; stale snapshot nie jest proof authorization.
  - Testy: unit/RTL, Emulator Suite i ręczny test dwóch urządzeń/PWA restart.

## Faza 5 — Utrzymanie

- [ ] **T-40** Cykliczny backup JSON (przypomnienie raz w miesiącu przy resecie).
- [ ] **T-41** Aktualizacja zależności co kilka miesięcy (`npm outdated`).

## Uwagi do statusów

- T-30, T-31 (podstawowe logowanie), T-33 i T-33a pozostają oznaczone jako wykonane na podstawie dotychczasowego stanu projektu.
- T-31a pozostaje otwarte, ponieważ weryfikacja allowlisty/membership w kliencie wymaga potwierdzenia w kodzie.
- T-32 jest otwarte: ręczne utworzenie dokumentów gospodarstwa w Firebase Console nie realizuje ekranów ani przepływów aplikacji.
- T-34 nie może być uznane za ukończone samym dodaniem klasy repozytorium; wymagane jest działające realtime w hookach.
- T-34b jest osobnym zadaniem, aby decyzje LWW i scalania duplikatów miały własne testy.
- T-34b opisuje bieżącą implementację częściowych zapisów i LWW. Nie spełnia nowej docelowej decyzji o konflikcie każdej konkurencyjnej edycji tego samego produktu; T-45 zastępuje ten aspekt dla normalnych edycji.
- T-43–T-47 są nowe zadania [ ]; ich kolejność jest T-43/T-44 niezależnie, następnie T-45, następnie T-46 i T-47.
- T-35/T-35a muszą uwzględniać częściowe sukcesy i limit 500 zapisów na pojedynczy batch.
