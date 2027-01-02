# Architektura aplikacji Lista zakupów

> Ten dokument opisuje granice architektury i sposób przepływu danych. Wymagania produktu znajdują się w `spec.md`, decyzje i kolejność prac w `plan.md`, a status realizacji w `tasks.md`.
>
> Rozróżniaj **stan obecny** od **stanu docelowego**. Element opisany jako docelowy nie jest automatycznie zaimplementowany.

## 1. Cel i zasady

Aplikacja to mobilna, instalowalna PWA do prowadzenia wspólnej listy zakupów przez dwie osoby. Najważniejsze właściwości:
- wygodna obsługa na telefonie, również jedną ręką;
- działanie offline;
- trwałość danych;
- prosta i możliwa do utrzymania architektura;
- możliwość późniejszej synchronizacji między urządzeniami bez uzależniania UI od konkretnej bazy danych.

Podstawowy kierunek: UI komunikuje się z warstwą danych przez hooki i kontrakt repozytorium. Nie powinien znać szczegółów Dexie ani Firestore.

## 2. Stos technologiczny

- Vite, React i TypeScript (`strict`);
- Tailwind CSS;
- PWA przez `vite-plugin-pwa`;
- Dexie / IndexedDB dla lokalnych danych;
- Firebase Authentication (Google) i Cloud Firestore dla trybu współdzielonego;
- Vitest i React Testing Library;
- hosting Cloudflare.

Nie dodawaj bibliotek ani kolejnych warstw bez konkretnej potrzeby. Faktyczną wersję zależności i dostępne skrypty sprawdzaj w `package.json` oraz plikach konfiguracyjnych — nie zakładaj, że dokumentacja zawsze odzwierciedla bieżący stan repozytorium.

## 3. Granice odpowiedzialności

### UI i komponenty

Komponenty odpowiadają za prezentację i interakcję. Nie powinny:
- otwierać bezpośrednio połączeń z Dexie lub Firestore;
- implementować własnej logiki zapisu danych;
- dublować walidacji, formularzy, powiadomień lub mechanizmów obsługi błędów.

### Features i hooki

Hooki w `src/features/*/hooks` udostępniają UI dane i operacje domenowe. Powinny korzystać z repozytorium, a nie z konkretnego adaptera bazy.

Aktualne hooki `useItems` i `useCategories` znajdują się w oddzielnych katalogach feature. Przed zmianą sprawdź ich faktyczne ścieżki, zależności, testy i sposób wstrzykiwania repozytorium.

### Warstwa danych

`src/data` zawiera typy domenowe, kontrakt repozytorium, implementacje adapterów i konfigurację przechowywania.

Najważniejsza granica:
- `ListRepository` — kontrakt operacji na liście;
- `DexieRepository` — lokalna implementacja;
- `FirestoreRepository` — implementacja współdzielona, aktywowana po potwierdzeniu uprawnień.

UI nie powinien zależeć od tego, która implementacja jest aktywna.

## 4. Model domenowy

Aktualny model TypeScript obejmuje:

- `Item`: `id`, `name`, `qty`, `unit`, `categoryId`, `checked`, `recurring`, `createdAt`, `updatedAt`, `deletedAt`;
- `Category`: `id`, `name`, `order`, `updatedAt`, `deletedAt`.

Typy domenowe są utrzymywane w `src/data/types.ts`. Daty w modelu aplikacji są liczbą milisekund Unix (`number`). Usuwanie jest logiczne (`deletedAt`), a nie fizyczne, co umożliwia cofanie operacji i przyszłą synchronizację.

Nie zmieniaj nazw, typów, semantyki ani identyfikatorów pól bez sprawdzenia wpływu na import/eksport, Dexie, testy i planowany adapter Firestore.

## 5. Repozytorium — obecny kontrakt

Aktualny interfejs znajduje się w `src/data/repository.ts`. Obejmuje:
- inicjalizację;
- jednorazowy odczyt produktów i kategorii;
- subskrypcje zmian produktów i kategorii;
- pełny zapis `upsertItem` oraz częściowe `updateItem` / `updateItems`;
- atomowe `mergeItems` dla dwóch aktywnych duplikatów;
- soft delete;
- operacje zbiorcze `bulkApply`.

`DexieRepository` obsługuje listę lokalną, a `FirestoreRepository` listę współdzieloną. Aktywne repozytorium wybiera przepływ synchronizacji po weryfikacji dostępu.

### Obserwacja zmian

Hooki obserwują kontrakt subskrypcji repozytorium (`subscribeItems` / `subscribeCategories`). Należy zachować:
- stan ładowania i obsługę błędów;
- poprawne odpinanie subskrypcji;
- testowalność i wstrzykiwanie repozytorium;
- ochronę przed dostarczeniem nieaktualnych danych po zmianie aktywnego repozytorium.

## 6. Tryby pracy — stan docelowy

Docelowo aplikacja automatycznie wybiera źródło danych:

1. Użytkownik niezalogowany lub nieuprawniony korzysta z lokalnego `DexieRepository`.
2. Użytkownik zalogowany może przejść do trybu współdzielonego dopiero po potwierdzeniu zweryfikowanego adresu e-mail, uprawnienia z allowlisty i członkostwa w gospodarstwie.
3. Uprawniony użytkownik korzysta z `FirestoreRepository`.
4. Nie ma ręcznego przełącznika trybu i nie ma dual-write.
5. Wylogowanie przełącza aplikację na Dexie i lokalną listę. Dane Firestore nie są kopiowane automatycznie do Dexie.

To opis kierunku docelowego, a nie deklaracja, że cały mechanizm jest już gotowy. Statusy realizacji sprawdzaj w `docs/tasks.md`.

## 7. Firebase i model współdzielony — stan docelowy

Planowany model Firestore:

```text
config/access
  allowedEmails: string[]

users/{uid}
  householdId: string

households/{householdId}
  name: string
  ownerUid: string
  createdAt: Timestamp

households/{householdId}/members/{uid}
  email: string
  role: "owner" | "member"
  joinedAt: Timestamp

households/{householdId}/products/{productId}
households/{householdId}/categories/{categoryId}
```

Dane produktów i kategorii są osobnymi dokumentami. ID dokumentu staje się ID modelu w aplikacji; nie należy przechowywać redundantnego pola `id`, jeśli adapter może wykorzystać `doc.id`.

### Autoryzacja

- Źródłem prawdy dla listy dozwolonych adresów jest `config/access.allowedEmails`.
- Nie używaj `VITE_FIREBASE_ALLOWED_EMAIL_1` ani `VITE_FIREBASE_ALLOWED_EMAIL_2`.
- Allowlista jest egzekwowana przez Firestore Security Rules. Klient nie powinien próbować bezpośrednio odczytywać `config/access`, jeśli Rules blokują taki odczyt.
- Weryfikacja klienta powinna potwierdzić e-mail i członkostwo, np. przez dozwolony odczyt własnego `users/{uid}` oraz dokumentu gospodarstwa.
- Samo ukrycie elementu UI nie jest zabezpieczeniem. Ostateczną ochronę danych zapewniają Security Rules.
- Nie aktywuj repozytorium współdzielonego, jeśli uprawnienie lub członkostwo nie zostało potwierdzone.

### Bezpieczeństwo cache i offline

Cache Firestore nie jest granicą bezpieczeństwa i nie może sam potwierdzać uprawnień. Zmiana konta lub gospodarstwa wymaga kontroli cyklu życia subskrypcji, repozytorium i cache. Nie ukrywaj po cichu danych ani nie porzucaj oczekujących zapisów podczas wylogowania.

Weryfikacja członkostwa używa `getDocFromServer`, więc dane z cache nie aktywują nowej sesji Firestore. `FirestoreRepository` śledzi trwające operacje zapisu, również wszystkie porcje `bulkApply`. Wylogowanie czeka na ich zakończenie, a następnie na `waitForPendingWrites()`; brak potwierdzenia lub anulowanie oczekiwania pozostawia użytkownika zalogowanego. Po udanym wylogowaniu query hooks odpinają poprzednie subskrypcje, a ich dane są niedostępne po zmianie repozytorium.

Aplikacja nie włącza trwałego cache IndexedDB: używa `getFirestore()` i nie wywołuje `clearIndexedDbPersistence()` ani `terminate()`. Każdy hook zarządza własnym cleanupem; nie wolno zamykać współdzielonego singletonu Firestore przy zmianie użytkownika. Jeśli trwały cache zostanie kiedyś dodany, wymagane będzie ponowne zaprojektowanie izolacji między kontami i kartami.

### Wynik audytu offline — stan bieżący

- Tworzenie, edycja i soft delete produktu są utrwalane najpierw w Dexie i istniejącym `PendingItemOutbox`; UI otrzymuje lokalną wartość natychmiast, a modal zamyka się po sukcesie lokalnej transakcji.
- Synchronizacja Firestore działa w tle i przetwarza operacje sekwencyjnie. Stabilny ID produktu i identyfikator operacji są zachowane po retry i reload.
- Wielokrotne edycje tego samego produktu z tą samą bazową rewizją są składane w jeden oczekujący state zamiast tworzenia identycznych stale rewizji.
- Create→Edit zachowuje create operation z zamierzoną końcową wartością. Create→Delete usuwa pending create; Edit→Delete zastępuje starsze edycje jedną soft-delete operation. Delete→Recreate używa nowego stabilnego ID.
- Konflikt zachowuje oczekiwany lokalny state i wersję serwerową; nie jest automatycznie ponawiany ani merge'owany.
- Status synchronizacji korzysta z metadata snapshotów i oczekujących zapisów. Stan offline przeglądarki, jeśli będzie pełniej zaimplementowany, musi zachować zasadę precedence nad synchronized/synchronizing.

## 8. Zasady synchronizacji i konfliktów — stan docelowy

### Częściowe aktualizacje i LWW

Stan obecny T-34b używa częściowych zapisów i LWW dla tego samego pola. Jest to bieżący mechanizm, który zachowuje zmiany różnych pól przy zwykłych operacjach, ale nie spełnia nowej docelowej reguły.

Docelowy mechanizm T-45 traktuje każdą konkurencyjną edycję tego samego produktu jako konflikt, nawet gdy użytkownicy zmienili inne pola:
- edycja przechwytuje bazową rewizję produktu;
- atomowy zapis po stronie serwera porównuje oczekiwaną i bieżącą rewizję;
- stale write nie może zastąpić nowszej wersji;
- zmiany nie są automatycznie scalane po polach;
- przyjęta rewizja jest zwiększana atomowo dla zaakceptowanego zapisu.

Stare częściowe `updateItem` / `updateItems` nie wystarczają same w sobie. Mogą pozostać jako część implementacji tylko wtedy, gdy zapisy są objęte atomowym oczekiwaniem rewizji.

### Duplikaty

- ID produktów są UUID, a nazwa nie jest unikalnym kluczem bazy.
- Równoległe dodanie tej samej nazwy offline może utworzyć dwa dokumenty.
- Po synchronizacji aplikacja może wykrywać aktywne duplikaty w dwóch etapach: deterministycznej normalizacji nazwy oraz lokalnym podobieństwie nazw.
- Normalizacja usuwa przypadki różnic bezpiecznie dla porównania, ale nie usuwa oryginalnej nazwy ani nie usuwa znaczących słów.
- Wariant podobny, np. `masło` i `masło jeśli na promocji`, jest sugestią, a nie automatycznym połączeniem.
- Aplikacja proponuje scalenie; nie scala automatycznie w tle.
- Przy propozycji synchronizacyjnej jako zachowywany rekord wybierany jest najstarszy według `createdAt` (przy remisie według ID); interfejs pokazuje ten wybór. Po potwierdzeniu jego ID zostaje zachowane, a drugi dokument jest soft-deleted. `mergeItems` ponownie sprawdza duplikaty w transakcji i aktualizuje tylko ilość, stan `checked` oraz metadane; ilości są przeliczane przez `mergeQty`, a niewspółmierne jednostki nie są sumowane.

## 9. Kategorie i migracja — stan docelowy

- Domyślne kategorie gospodarstwa są inicjalizowane idempotentnie, z deterministycznymi ID. Dwa urządzenia nie powinny tworzyć duplikatów.
- Produkty z Dexie nie są automatycznie wysyłane do Firestore po zalogowaniu.
- Migracja Dexie → gospodarstwo wymaga świadomej zgody użytkownika.
- Migracja zachowuje źródłowe dane Dexie.
- Musi być idempotentna i wznawialna po częściowym błędzie; ponowienie nie może dublować rekordów ani ponownie sumować ilości już przetworzonych.
- Firestore WriteBatch ma limit 500 zapisów. Planowany limit roboczy to około 400–450 operacji na porcję. Wieloporcjowa migracja nie jest globalnie atomowa; wymaga checkpointów, postępu i bezpiecznego retry.

Szczegóły są opisane w `docs/plan.md` i zadaniach T-34–T-35a. Nie implementuj migracji w ramach T-34, jeśli zakres zadania jej nie obejmuje.

## 10. Struktura katalogów

Traktuj poniższy układ jako orientacyjny, nie jako nakaz przebudowy istniejącego repozytorium:

```text
src/
  data/
    types.ts
    repository.ts
    repositoryInstance.ts
    dexieRepository.ts
    firestoreRepository.ts   # planowane
    db.ts
    firebase.ts
    firebaseConfig.ts
  features/
    items/
    categories/
    transfer/
    auth/                     # sprawdź rzeczywistą lokalizację
    sync/                     # sprawdź rzeczywistą lokalizację
  components/
  lib/
docs/
  spec.md
  plan.md
  tasks.md
  architecture.md
```

Zawsze sprawdzaj rzeczywisty układ plików przed zmianą. Nie przenoś plików tylko po to, aby dopasować je do tego przykładu.

## 11. Audyt startupu, autoryzacji i recovery — stan obecny

### Potwierdzony cykl startupu

- `App` tworzy jeden stan `useAuth`, przekazuje go do `useActiveRepository`, a UI zawsze otrzymuje pojedynczą implementację repozytorium.
- Początkowy stan zależy od konfiguracji Firebase: gdy Firebase jest skonfigurowany, stan to `loading`; w przeciwnym razie `local`.
- `useAuth` używa `onAuthStateChanged` z Firebase Auth. Firebase Auth ma domyślną trwałość przeglądarkową; aplikacja nie wywołuje własnego `setPersistence`. Ten punkt potwierdza możliwość przywrócenia sesji, ale sam nie potwierdza autoryzacji.
- Po stanie `User` aplikacja najpierw sprawdza `emailVerified`, a potem serwerowy dokument `users/{uid}` i dokument członkostwa `households/{householdId}/members/{uid}` przez `getDocFromServer`.
- Brak dokumentu, złe `householdId`, brak członkostwa i `permission-denied` oznaczają `unauthorized` i przełączają UI na osobny personal `DexieRepository`.
- `unavailable`, `deadline-exceeded`, `network-request-failed`, `cancelled` oraz inne błędy techniczne oznaczają `authorization-pending`; Firebase session nie zostaje wylogowana, a matching snapshot/outbox pozostają lokalnie dostępne bez remote listenerów i transmisji.
- `useActiveRepository` przełącza się na `FirestoreRepository` tylko dla `auth.status === 'authenticated'`. Definitywny deny blokuje snapshot na warstwie danych i zachowuje household outbox izolowany od konta oraz personal Dexie.

### Potwierdzona luka recovery

- Zdarzenia przeglądarkowe `online` i `offline` nie są obsługiwane przez `useAuth` ani przez repozytorium.
- Jedynym użyciem `navigator.onLine` jest blokada `signInWithPopup` podczas logowania. Nie uruchamia ono ponownej weryfikacji po zmianie sieci.
- Po nieudanej weryfikacji w callbacku `onAuthStateChanged` aplikacja nie ma retry, workera ani ponownego wywołania `verifyHouseholdAccess`.
- `onAuthStateChanged` może potwierdzić User offline, ale serwerowy odczyt nieudany może pozostawić stan `local`. Brak kolejnego callbacka auth nie gwarantuje ponownej weryfikacji po reconnect; tak powstaje trwałe utknięcie do czasu ręcznego reloadu lub ponownego logowania.
- Jest to potwierdzona przyczyna obserwowanego przejścia z startu offline do Dexie i braku automatycznego przejścia do Firestore po powrocie sieci.

### Repozytoria i dane

- `listRepository` jest singletonem `DexieRepository` opartym na jednej bazie IndexedDB `shopping-list`.
- Dexie ma osobną tabelę `pendingItemOperations` z polami `accountId` i `householdId`; operacje są trwałe, współdzielone sekwencyjnie i coalescowane.
- `useActiveRepository` nie tworzy Firestore przed potwierdzonym auth. Przy zmianie konta lub gospodarstwa stary repository nie jest zwracany po opóźnionym resolve inicjalizacji.
- Hooki `useItems` i `useCategories` używają `useRepositoryQuery`, które czyści starą subskrypcję i inicjalizuje nowy repozytorium, więc nie pokazują danych poprzedniego household po poprawnej zmianie.
- Wylogowanie nie kopiuje danych Firestore do Dexie i nie uruchamia migracji. Brak danych Firestore w osobnej cache IndexedDB aplikacji nie został potwierdzony jako problem utraty danych — lokalnie dostępne dane współdzielone zależą od SDK/cache i outboxa.
- `FirestoreRepository` może emitować lokalne overrides i trwałe operacje outboxa.
- `sharedHouseholdSnapshots`, `sharedSnapshotItems` i `sharedSnapshotCategories` przechowują dedykowany snapshot gospodarstwa account/household w Dexie. Snapshot zapisuje serwerowo potwierdzone dane i nie jest osobną listą personalną.
- `SharedSnapshotRepository` podczas `authorization-pending` rzutuje matching snapshot i household outbox bez inicjalizacji Firestore, listenerów lub transmisji.
- Po potwierdzeniu autoryzacji `FirestoreRepository` podejmuje retry tylko dla operacji bieżącego account/household.
- Retry usuwany jest dopiero po acknowledged write; rewizje zastające zachowywane są jako konflikty, a definitywny `permission-denied`/`unauthenticated` blokuje dalszą transmisję i zachowuje outbox.

### Firestore cache — stan obecny

- `getFirebaseFirestore()` w `src/data/firebase.ts` wywołuje `getFirestore(app)` i nie włącza opcji `persistentLocalCache` ani `persistentMultipleTabManager`.
- Aplikacja nie wywołuje `setPersistence`, `enableIndexedDbPersistence`, `clearIndexedDbPersistence` ani `terminate`.
- Firebase SDK używa domyślnego trybu cache pamięciowego dostępnego dla bieżącego procesu, chyba że konfiguracja SDK nie została zmieniona na inną persystencję w przyszłości.
- Nie należy zatem zakładać, że obecne snapshoty Firestore są trwałą cache IndexedDB i przetrwają zamknięcie PWA.
- Firebase Auth ma domyślną trwałość przeglądarkową używaną przez `getAuth(app)`, ale nie potwierdza bieżącego członkostwa ani nie udostępnia snapshotu aplikacji.

### Porównanie storage offline

**Opcja A: persistent Firestore cache**

Zalety:
- SDK może trwałe przechowywać dokumenty i snapshoty, a Firestore listeners mogą odtworzyć je po restarcie.
- `onSnapshot` może świadczyć o cache/server metadata, ale nie o aktywnym połączeniu ani aktualnym autoryzowaniu.

Ograniczenia i ryzyka:
- Firestore cache nie jest dowodem allowlisty ani członkostwa i może być dostępne po odwołaniu uprawnień.
- Cache nie zna semantyki osobnego account/household snapshotu ani aplikacyjnej wersji konfliktów.
- Automatyczna synchronizacja SDK może próbować wysłać własne pending writes, co może obejść kolejkę i rewizję outboxa.
- Wiele kont i kart wymagają osobnej kontroli izolacji oraz cache cleanup; obecna aplikacja tego nie implementuje.
- Niezpełny wynik query lub stale snapshot może podawać częściową listę bez informacji o rzutowaniu outboxa.

**Opcja B: aplikacyjny shared snapshot w dedykowanej Dexie**

Zalety:
- Snapshot jest jednoznacznie oznaczony `accountId`, `householdId`, czasem potwierdzenia i metadanymi źródła.
- Oddziela osobną listę Dexie od listy współdzielonej i nie pozwala zautomatyzować migracji.
- Snapshot może być aktualizowany wyłącznie ze serwerowo potwierdzonych snapshotów Firestore.
- Widok można złożyć ze snapshotu i account/household-scoped outboxa bez zależności od Firestore cache.
- Izolacja kont i householdów może być egzekwowana przez indeksy i testy aplikacji.

Ograniczenia i ryzyka:
- Wymaga nowej tabeli/migracji Dexie i pola definiującego czas stale.
- Snapshot musi być transakcyjnie koordynowany z outboxem, aby stale snapshot nie ukrywał ani nie nadpisywał zmian lokalnych.
- Musi obsługiwać częściowe snapshoty dla produktów i kategorii oraz nie przyjmować danych od poprzedniego household.
- Nie może samodzielnie potwierdzać bieżącej autoryzacji po restarcie.

**Rekomendacja**

Wybrać wariant B jako podstawę, bez zależności od persistent Firestore cache. Ostateczny lokalny state shared-listy powinien należeć do dedykowanej tabeli snapshotu Dexie, z osobnym account/household scope. Wprowadzenie persistence Firestore nie jest wymagane i nie powinno być podejmowane w tym zadaniu, ponieważ automatyczna synchronizacja SDK mogłaby obejść outbox i rewizję.

Snapshot i outbox współpracują następująco:
1. Serwerowo potwierdzony snapshot jest zapisywany po account/household wraz z `accountId`, `householdId` i `lastConfirmedAt`.
2. Potwierdzony snapshot nie jest w czasie offline edytowany; stan potwierdzony i niepotwierdzony zachowują osobne reprezentacje.
3. Outbox przechowuje wyłącznie zamierzone zmiany gospodarstwa, stabilne operation ID, bazową rewizję i kolejność.
4. Widok offline jest projekcją `ostatni potwierdzony snapshot + outbox` i nie może powstać z samego outboxa.
5. Po reconnect i serwerowej autoryzacji remote repository pobiera świeży stan i reconciliuje niepowodzenia, konflikty i acknowledged operations.
6. Po ukończonej synchronizacji snapshot może być zastąpiony/uzupełniony stanem autorytatywnym serwera, a zakończone operacje usuwane z outboxa.
7. Konflikty i retry pozostają w istniejącej rewizyjnej polityce; snapshot nie jest mechanizmem rozwiązania konfliktu ani zlewaniem stale values.

### Odpowiedzialności

- Zdarzenia przeglądarkowe są jedynie hintem sieciowym i mogą uruchamiać retry.
- Firebase Auth określa, czy trwa sesja i dostarcza aktualny User.
- Serwerowe odczyty `getDocFromServer` określają aktualną autoryzację i household.
- Firestore snapshot metadata agregują potwierdzenie snapshotów i pending writes, ale nie są pełnym testem sieci Firebase.
- Outbox jest odpowiedzialny za trwałe zamierzone zmiany produktu i ich izolację przez account/household.
- Personal `DexieRepository` jest odpowiedzialny wyłącznie za personal/local-only data.
- Dodatkowy shared snapshot i household outbox są osobnymi, account/household-scoped strukturami Dexie.
- `DexieRepository` i jego baza nie są automatyczną migracją ani cache'em gospodarstwa.
- Remote `FirestoreRepository` jest osobną implementacją aktywowaną dopiero po serwerowej autoryzacji.

### Docelowy model startupu i recovery

Modele stanu są oddzielnymi wymiarami:

- **Authentication**: `initializing`, `authentication-pending`, `authenticated`, `unauthenticated`.
- **Authorization**: `unknown`, `authorization-pending`, `authorized`, `unauthorized`, `authorization-error`.
- **Repository/source**: `local-only`, `shared-offline`, `shared-online`.
- **Synchronization**: `idle`, `syncing`, `synchronized`, `pending`, `sync-error`, `conflict-pending`.

`authentication-pending` oznacza, że trwa przywracanie Firebase User. `authorization-pending` oznacza, że użytkownik jest znany, ale serwer nie potwierdził jeszcze pozwolenia. `unauthorized` oznacza definitywną odmowę serwerową; nie może być ustawiony przez błędy sieciowe.

Docelowe przejścia:
1. Start: jeśli Firebase nie jest skonfigurowane — Dexie.
2. Start z Firebase: `initializing`; Auth pozostaje źródłem sesji.
3. `User` dostępny: `authorization-pending`, Dexie może pozostać aktywne, dopóki serwer nie potwierdzi dostępu.
4. Serwerowa weryfikacja nie powiodła się technicznie: zachować `authorization-pending`, bez automatycznego `unauthorized` i bez otwierania Firestore.
5. Zdarzenie `online` lub trwały retry: ponowić weryfikację dostępu i, po sukcesie, przygotować `FirestoreRepository`.
6. Serwerowy brak uprawnień: `unauthorized`, Dexie i komunikat o braku dostępu, bez danych gospodarstwa.
7. Authowa sesja potwierdzona: odpiąć starą subskrypcję, aktywować nowe repozytorium i uruchomić retry outboxa.
8. `offline`: zachować aktywny tryb i dane; nie zmieniać użytkownika ani household.
9. `online`: retry autoryzacji/repozytorium i pending operations; sprawdzić realne snapshoty serwera.
10. Sign-out: zatrzymać przełączanie i subskrypcje, zachować izolację, czekać na zapis tylko tam, gdzie to możliwe i bezpieczne.

Repository activation jest inną operacją niż lokalny shared access:
- matching shared snapshot i outbox mogą być odczytywane i aktualizowane przed autoryzacją;
- personal local-only data pozostają osobnym repozytorium i nie są używane do projekcji shared listy;
- remote Firestore listener/subscription i outbox transmission pozostają zablokowane do serwerowej autoryzacji;
- po autoryzacji aktywowane jest remote repository, którego snapshot może być reconciliowany z istniejącym local confirmed base i outboxem.

Stan aktywnego źródła danych jest wyznaczany osobno:
- bez znanej sesji: `local-only`;
- znana sesja i ostatnio potwierdzony account/household offline: `shared-offline`, jeśli istnieje matching snapshot;
- znana sesja bez snapshotu: nie podajeć danych jako shared; użyć personal/local-only albo oczekiwania;
- serwerowa autoryzacja potwierdzona i repository zainicjalizowane: `shared-online`;
- definitywna odmowa: `unauthorized` i niedostępne shared snapshot/synchronization.

Autoryzacja offline snapshotu opiera się na ostatnim udanym serwerowym potwierdzeniu, ale nie jest bieżącą autoryzacją. Po reconnect stan `authorization-pending` musi zostać rozwiązany przez `getDocFromServer` przed zmianą na `shared-online` i przed startem synchronizacji.

Wybrane dane źródłowe, restauracja lokalnego shared cache, synchronizacja outboxa i migracja lokalna są osobnymi odpowiedzialnościami i nie mogą być wykonywane jako jedna niejawna operacja.

## 12. Zasady zmian architektonicznych

Przed zmianą kontraktu repozytorium, modelu danych, autoryzacji, strategii offline/cache lub migracji:
1. prześledź aktualny przepływ danych w kodzie;
2. sprawdź wszystkie implementacje interfejsu i jego użycia;
3. sprawdź testy i zależności;
4. określ wpływ na Dexie, Firestore, PWA i istniejące dane;
5. przedstaw plan i poczekaj na akceptację, jeśli zmiana jest przekrojowa lub ryzykowna.

Po zaakceptowanej zmianie aktualizuj istniejące dokumenty SDD w odpowiednich miejscach. Nie utrzymuj drugiej kopii wymagań w tym pliku.
