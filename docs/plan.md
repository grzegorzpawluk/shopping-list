# Plan techniczny: Lista zakupów

Plik: `docs/plan.md` · Odpowiada na pytanie **JAK** budujemy (zgodnie z `docs/spec.md`).

## 1. Decyzje architektoniczne

| # | Decyzja | Uzasadnienie |
|---|---|---|
| D1 | PWA zamiast aplikacji natywnej | Jedna baza kodu, instalacja z przeglądarki. |
| D2 | Vite + React + TypeScript strict | Znany stack i szybki cykl developmentu. |
| D3 | Tailwind CSS | Spójny mobile-first UI. |
| D4 | Dexie / IndexedDB jako storage lokalny | Offline i lokalna reaktywność. |
| D5 | `ListRepository` jako granica danych | UI nie zależy od konkretnego storage. |
| D6 | Soft delete + `updatedAt` | Obsługa cofania, synchronizacji i migracji. |
| D7 | Firebase Spark: Auth + Firestore | Realtime i SDK offline. |
| D8 | Cloudflare Pages | Hosting i deploy z GitHuba. |
| D9 | Brak routera | Jeden ekran i dialogi. |
| D10 | Duplikaty nazw wykrywane w aplikacji | Baza nie egzekwuje unikalności; pozwala to działać offline. |
| D11 | Automatyczny wybór repozytorium | Dexie dla niezalogowanego, Firestore dla zalogowanego i uprawnionego. |
| D12 | Centralna allowlista w `config/access.allowedEmails` | Jedno źródło prawdy, egzekwowane przez Rules; bez zmiennych `VITE_FIREBASE_ALLOWED_EMAIL_*`. |
| D13 | Migracja Dexie → gospodarstwo tylko po zgodzie | Brak automatycznego kopiowania danych. |
| D14 | Bezpieczne przełączanie i kontrola cache | Brak ujawnienia danych i ukrywania oczekujących zapisów. |
| D15 | Konkurencyjne edycje kompletnego produktu: optimistic concurrency + conflict resolution | Każda edycja stalej rewizji jest konfliktem; pola nie są automatycznie scalane. |
| D16 | Duplikaty między urządzeniami: chwilowo dopuszczalne, scalanie proponowane użytkownikowi | Brak blokad nazw i automatycznego, zaskakującego łączenia. |
| D17 | Produkty i kategorie jako osobne dokumenty | Niezależne aktualizacje i mniejsze konflikty. |
| D18 | Operacje zbiorcze dzielone na porcje | Firestore WriteBatch ma limit 500 zapisów; migracja musi być wznawialna. |
| D19 | Domyślne kategorie inicjalizowane idempotentnie | Dwa urządzenia nie powinny utworzyć kopii kategorii systemowych. |
| D20 | Duplikaty: dwa etapy — deterministyczna normalizacja, następnie lokalna podobieństwo | Zwiększa tolerancję dla emoji i dodatkowych informacji bez blokowania użytkownika ani usuwania nazwy. |
| D21 | Offline: trwała kolejka/outbox z lokalnym UI | Tworzenie, edycja i soft delete są zapisane najpierw w Dexie i outboxie, a synchronizacja Firestore działa w tle. Wielokrotne edycje tego samego produktu są składane w jeden pending state; replay ponownie sprawdza bazową rewizję atomowo i nie przyjmuje stalej wersji. |
| D22 | Walidacja formularza produktu: błędy pola w miejscu | Zachowuje mobile-first i dostępność bez duplikowania implementacji formularza. |
| D23 | Recovery startupu i trwały shared snapshot rozdzielone od wyboru repozytorium | Firebase Auth i serwerowa autoryzacja są osobnymi stanami; błąd sieci nie staje się deny. Poprzednio autoryzowany household ma dedykowany, immutable confirmed Dexie snapshot account/household i osobny household outbox. Snapshot i lokalny outbox mogą działać offline; remote Firestore repository i transmitowanie są uruchamiane dopiero po serwerowej autoryzacji. Dane osobiste, snapshot, outbox i migracja pozostają rozdzielone. |

## 2. Struktura projektu

Aktualny układ należy zachować, dopasowując go do faktycznego kodu. Docelowo:

```text
src/
  data/
    types.ts
    repository.ts
    repositoryInstance.ts
    dexieRepository.ts
    firestoreRepository.ts
    db.ts
    seed.ts
    firebase.ts
    firebaseConfig.ts
  features/
    auth/
    sync/
    items/
    categories/
    transfer/
  components/
  lib/
```

Nie twórz nowej, równoległej architektury bez sprawdzenia istniejących folderów i importów. W szczególności `useItems` i `useCategories` znajdują się w osobnych katalogach feature.

## 3. Docelowy model Firestore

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
  name: string
  qty: number
  unit: Unit
  categoryId: string
  checked: boolean
  recurring: boolean
  createdAt: Timestamp
  updatedAt: Timestamp
  deletedAt: Timestamp | null
  updatedBy?: string

households/{householdId}/categories/{categoryId}
  name: string
  order: number
  createdAt: Timestamp
  updatedAt: Timestamp
  deletedAt: Timestamp | null
  isDefault?: boolean
```

### 3.1 Produkty

- Jeden produkt = jeden dokument w `products`.
- ID dokumentu jest stabilnym UUID wygenerowanym przez klienta. Nie przechowuj osobnego pola `id`, jeśli adapter może pobrać ID z `doc.id`.
- Nie używaj nazwy produktu jako ID. Nazwa nie jest unikalna w Firestore.
- Nie zapisuj tablicy produktów w dokumencie gospodarstwa.
- Każdy zapis produktu powinien dotyczyć tylko zmienianych pól, o ile operacja domenowa tego wymaga. Przykład: tapnięcie checkboxa zmienia `checked`, nie powinno bez potrzeby nadpisywać równocześnie `qty`, `name` i `categoryId`.
- Pełny `upsertItem` może być potrzebny do importu/migracji, ale nie powinien być domyślnym mechanizmem dla każdej małej interakcji.

### 3.2 Kategorie

- Jeden dokument na kategorię.
- ID kategorii systemowych są deterministyczne i identyczne na wszystkich urządzeniach.
- Inicjalizacja domyślnych kategorii wykonuje się tylko wtedy, gdy gospodarstwo nie ma kategorii lub brakuje konkretnych kategorii systemowych. Operacja jest idempotentna.
- Usuwanie kategorii przenosi aktywne produkty do „Inne” i soft-deletes kategorię. Operacja musi uwzględnić limit batch i częściowe niepowodzenia.

### 3.3 Czas

- W Firestore: `Timestamp`, najlepiej `serverTimestamp()` dla `updatedAt`.
- W modelu domenowym: Unix ms (`number`), aby zachować zgodność z Dexie i istniejącymi typami.
- Adapter mapuje `Timestamp` ↔ Unix ms.
- `createdAt` jest ustawiane przy pierwszym utworzeniu i nie jest zmieniane przy zwykłej edycji.
- `updatedAt` jest aktualizowane przy każdej zmianie.
- Nie polegaj wyłącznie na zegarze urządzenia jako źródle rozstrzygania konfliktów.

## 4. Kontrakt repozytorium i warstwa obserwacji

Obecny `ListRepository` i hooki trzeba zweryfikować przed implementacją. Docelowo repozytorium powinno obsługiwać:
- `initialize()`;
- jednorazowy odczyt `getItems()` / `getCategories()`;
- subskrypcję `subscribeItems(callback, onError)`;
- subskrypcję `subscribeCategories(callback, onError)`;
- `upsertItem`, `softDeleteItem`, `upsertCategory`, `softDeleteCategory`;
- `bulkApply` dla operacji zbiorczych;
- w razie potrzeby jawne metody/kontrakt statusu synchronizacji i zamykania repozytorium.

**Ważna luka do rozwiązania w T-34:** aktualny `useRepositoryQuery` używa `useLiveQuery` z `dexie-react-hooks`. To jest mechanizm specyficzny dla Dexie i nie będzie reagował na snapshoty Firestore. Hooki muszą obserwować abstrakcyjne `subscribeItems` / `subscribeCategories` repozytorium albo używać innego wspólnego mechanizmu subskrypcji. Nie wystarczy dodać `FirestoreRepository`, jeśli UI nadal obserwuje wyłącznie Dexie.

Przed zmianą kontraktu należy sprawdzić:
- aktualne testy hooków i repozytorium;
- wszystkie miejsca użycia `useRepositoryQuery`;
- wstrzykiwanie repozytorium w testach;
- obsługę inicjalizacji, loading, błędów i cleanup subskrypcji;
- czy callbacki nie dostarczają nieaktualnych danych po zmianie aktywnego repozytorium.

## 5. Strategia konfliktów

### 5.1 Obecna implementacja i docelowa zmiana

- Aktualne zadanie T-34b zastąpiło odrębne pola częściowymi zapisami i LWW. Jest to bieżąca implementacja dla zwykłych edycji, ale nie spełnia nowej decyzji, że każda konkurencyjna edycja tego samego produktu jest konfliktem.
- Nowe zadanie T-45 wprowadza rewizję kompletnego produktu, bazową rewizję przechwyconą przy rozpoczęciu edycji i atomowy zapis oczekującej rewizji.
- Najprostsza docelowa forma zapisu jest transakcyjna: odczytać aktualny produkt i sprawdzić oczekiwaną rewizję, a dopiero potem zaakceptować cały wpisany rekord i zwiększyć rewizję.
- Klient nie może uznać konfliktu wyłącznie przez porównanie lokalnych danych i następnie wykonać zwykłego `updateDoc` lub `setDoc`.
- `serverTimestamp()` pozostaje źródłem metadanych czasu, ale nie zastępuje wersji przy atomowym rozstrzyganiu edycji.
- Kwestia zgodności danych bez rewizji musi być zaplanowana w T-45: produkty utworzone przed migracją potrzebują bezpiecznej początkowej rewizji lub równoważnej obsługi migracji.

### 5.2 Kontrakt repozytorium i edycje

- Wydzielić API edycji z bazową rewizją, np. rozszerzenie `updateItem`/`updateItems` o expected revision, albo jawny `updateItemIfRevision`, bez równoległego kontraktu o tej samej odpowiedzialności.
- Tworzenie i usuwanie muszą mieć określoną relację do rewizji i konfliktów.
- `upsertItem`/`bulkApply` mogą być nadal używane do tworzenia i kontrolowanych operacji wsadowych, ale zwykła edycja nie może omijać sprawdzenia rewizji.
- Dexie powinien przechowywać identyczny kontrakt bazowej i zamierzonej wersji, aby konflikt był możliwy po przejściu online i aby lokalna edycja pozostała trwała.

### 5.3 Stale wersje, konflikty i UI

- Stale write zakończy się konfliktem po atomowym odczycie aktualnej wersji serwerowej.
- UI T-47 pokazuje obie wersje i różnice; nie zapisuje automatycznie połączonych pól.
- `Keep server`, `Apply mine` i ręczne połączenie wymagają ponownej atomowej weryfikacji najnowszej rewizji.
- Wielokrotne konflikty są grupowane i nie blokują bezpowiadomieniowo niezwiązanych operacji.

### 5.4 Duplikaty i dwa etapy detekcji

- ID UUID powoduje, że równoległe dodanie tej samej nazwy offline tworzy dwa dokumenty.
- Etap A: deterministyczna normalizacja obejmuje trim, małe litery, białe znaki, Unicode, diakrytyki, `ł`, emoji i dekoracje bez usuwania znaczących słów.
- Etap B: lokalna, niedroga podobieństwo nazw może sugerować np. `masło` i `masło jeśli na promocji`; nie może samoczynnie usuwać, blokować ani scalać.
- Po synchronizacji UI wykrywa aktywne duplikaty po obu etapach i zawsze proponuje wybór użytkownika.
- Oryginalna nazwa pozostaje bez zmian; dokładne dopasowanie po normalizacji również jest tylko sugestią.
- Aplikacja proponuje scalenie; nie scala automatycznie w tle.
- Dla propozycji synchronizacyjnej zachowywany jest najstarszy dokument według `createdAt` (przy remisie według ID), a wybór jest pokazany użytkownikowi.
- Scalenie dwóch już zapisanych produktów jest transakcyjne: ponownie sprawdza aktywność i znormalizowane nazwy, zachowuje wybrany dokument, sumuje przez `mergeQty` i soft-deletes drugi dokument.
- Jednostki niewspółmierne nie są sumowane; użytkownik może pozostawić produkty osobno.
- Nie używaj globalnych lock documents ani unikalnego indeksu nazwy. Firestore nie zapewnia prostego constraintu unikalności po znormalizowanej nazwie.

## 6. Pierwsze zasilenie gospodarstwa i migracja

### 6.1 Skąd biorą się kategorie

- Po aktywacji repozytorium Firestore sprawdź, czy gospodarstwo ma kategorie.
- Jeśli nie ma, utwórz domyślne kategorie z deterministycznymi ID.
- Operacja musi być idempotentna, odporna na dwa urządzenia startujące jednocześnie.
- Nie nadpisuj istniejących nazw ani kolejności kategorii przy każdym starcie.

### 6.2 Skąd biorą się produkty

- Nie kopiuj automatycznie produktów z Dexie przy logowaniu.
- Użytkownik dostaje podsumowanie lokalnych danych i jawnie wybiera migrację.
- Migracja kopiuje/scala produkty i lokalne kategorie do `households/{hid}/products` i `categories`.
- Jeżeli użytkownik odrzuci migrację, dane lokalne zostają w Dexie, a lista współdzielona pozostaje listą gospodarstwa.
- Po rozpoczęciu normalnej pracy w Firestore nowe produkty i zmiany są zapisywane bezpośrednio do Firestore.

### 6.3 Idempotencja i wznowienie

Migracja nie może być prostą pętlą `bulkApply` bez śledzenia postępu. Po błędzie częściowym ponowienie nie może:
- tworzyć kolejnych kopii dokumentów;
- ponownie dodawać ilości do produktów, które zostały już skutecznie scalone;
- usuwać lub modyfikować źródła Dexie.

Zaprojektuj mechanizm deterministycznych ID/checkpointów lub inny bezpieczny sposób wykrywania już wykonanych elementów. Zachowaj źródłowe dane Dexie bez zmian. Pokaż liczbę przetworzonych, pominiętych i błędnych rekordów.

### 6.4 Limity operacji

- Pojedynczy Firestore WriteBatch ma limit 500 zapisów.
- Stosuj bezpieczny limit roboczy mniejszy niż 500, np. 400–450, aby zostawić margines na operacje pomocnicze.
- Każda porcja jest zatwierdzana osobno; cała migracja nie jest atomowa, jeśli obejmuje wiele batchy.
- Zapisuj postęp po zatwierdzeniu każdej porcji.
- Obsłuż błąd batcha, przerwanie aplikacji i ponowienie.
- Nie wykonuj nieograniczonej równoległości; użyj sekwencyjnych batchy lub małej kontrolowanej współbieżności.
- Dla usuwania kategorii, importu, resetu i scalania również sprawdzaj liczbę operacji. Nie zakładaj, że 500 produktów zawsze zmieści się w jednym batchu, jeśli dochodzą kategorie i dokumenty pomocnicze.

## 7. Przełączanie repozytoriów i offline

1. Start: Dexie dla niezalogowanego użytkownika.
2. Przy każdym logowaniu Google umożliw wybór konta i sprawdź `email_verified`.
3. Odczytaj `users/{uid}` i zweryfikuj członkostwo gospodarstwa. Security Rules pośrednio egzekwują allowlistę z `config/access`.
4. Przy jednoznacznej odmowie dostępu pokaż komunikat o braku dostępu; zachowaj go przez automatyczne wylogowanie i pozwól kontynuować lokalnie albo wybrać inne konto. Błędy sieciowe i techniczne pozostaw w osobnej kategorii.
5. Dopiero po sukcesie aktywuj Firestore.
6. Zatrzymaj poprzednie subskrypcje i nie renderuj danych starego repozytorium jako danych nowego.
7. Wylogowanie: przełącz na Dexie; nie kopiuj Firestore do Dexie.
8. Jeśli operacje są oczekujące lub stan synchronizacji jest nieznany, nie przełączaj po cichu. Pokaż stan i bezpieczną możliwość anulowania.
9. Cache Firestore nie może być traktowany jako autoryzacja. Security Rules chronią serwer, a aplikacja musi kontrolować UI przy zmianie użytkownika/gospodarstwa.

### T-34a — decyzje cyklu życia cache i offline

- Aplikacja korzysta z `getFirestore()` bez włączania trwałego cache IndexedDB. Nie wywołuje `clearIndexedDbPersistence()` ani `terminate()`; Firestore jest współdzielonym singletonem, a aktywne hooki odpinają własne subskrypcje.
- Weryfikacja dostępu używa odczytów z serwera (`getDocFromServer`) dla dokumentu użytkownika i członkostwa. Cache i snapshoty offline nie potwierdzają nowej sesji ani członkostwa.
- `FirestoreRepository` śledzi obietnice trwających zapisów, w tym pełną operację wieloporcjowego `bulkApply`. Przed wylogowaniem aplikacja czeka na zakończenie tych operacji, a następnie używa `waitForPendingWrites()`. SDK potwierdza zapisy oczekujące w chwili wywołania; offline obietnica może pozostać nierozstrzygnięta, a zmiana użytkownika może ją odrzucić. Wylogowanie następuje dopiero po potwierdzeniu i bez zmiany użytkownika.
- Oczekiwanie można anulować bez wylogowania. Błąd lub nieznany stan synchronizacji pozostawia konto zalogowane i pokazuje komunikat; UI nie deklaruje, że dane zostały zsynchronizowane.
- Przy zmianie auth lub gospodarstwa cleanup zatrzymuje poprzednie subskrypcje, a zapytania nie udostępniają danych przypisanych do poprzedniego repozytorium.
- Przywrócenie trwałego cache w przyszłości wymaga odrębnej decyzji o izolacji kont, kart i cyklu życia `clearIndexedDbPersistence()`.

## 8. Fazy

### Faza 0 — Przygotowanie

Repozytorium, dokumentacja, instrukcje Copilota.

### Faza 1 — MVP lokalne

Szkielet, model, lista, kategorie, sortowanie, reset, import/eksport.

### Faza 2 — PWA i wdrożenie

Manifest, service worker, Cloudflare Pages, instalacja i test offline.

### Faza 3 — Dopieszczenie (opcjonalnie)

Autouzupełnianie, drag & drop, animacje.

### Faza 4 — Synchronizacja

1. Firebase i Auth (wykonane).
2. Security Rules i testy Emulator Suite (wykonane).
3. Weryfikacja allowlisty/membership w kliencie.
4. Implementacja `FirestoreRepository` i wspólnego modelu subskrypcji.
5. Bezpieczne przełączanie repozytoriów/cache.
6. Migracja Dexie → Firestore z porcjowaniem i checkpointami.
7. Testy na dwóch urządzeniach.
8. Konfiguracja wdrożenia.
9. Status synchronizacji w nagłówku: agregować metadane istniejących subskrypcji produktów i kategorii przez kontrakt repozytorium; nie dodawać Firestore listenerów ani polling. Zielony status wymaga serwerowych snapshotów obu kolekcji bez pending writes. Gdy serwer nie potwierdzi danych, używać stanu bursztynowego; publiczny Firestore Web SDK nie pozwala wiarygodnie wykrywać offline, więc nie wywnioskować tego z `fromCache`/`navigator.onLine`.

**Docelowy przepływ:**

1. Start aplikacji: Dexie jest repozytorium dla niezalogowanego użytkownika.
2. Po Google Auth sprawdzany jest `email_verified`.
3. Klient odczytuje własny `users/{uid}`; Security Rules dopuszczają odczyt wyłącznie dla użytkownika zweryfikowanego i obecnego na allowliście. Następnie potwierdzane jest członkostwo.
4. Dopiero wtedy aktywuje się FirestoreRepository.
5. Inicjalizacja sprawdza kategorie gospodarstwa i idempotentnie dodaje brakujące domyślne.
6. Aplikacja proponuje migrację lokalnych danych Dexie; nie wykonuje jej bez zgody.
7. Po migracji nowe zmiany trafiają do Firestore.
8. Wylogowanie przywraca Dexie, bez kopiowania danych chmurowych.
9. Przełączenie jest blokowane lub wymaga decyzji użytkownika, jeśli stan oczekujących zapisów nie jest bezpieczny.

### Faza audytu recovery offline

Audyt potwierdził brak mechanizmu ponownej weryfikacji po odzyskaniu sieci, a nie potwierdził problemu dual-write ani utraty outboxa. Implementację recovery należy prowadzić w osobnych fazach:

1. **Stany autoryzacji i inicjalizacji**
   - Rozdzielić `loading`, `authorization-pending`, serwerowy błąd techniczny i `unauthorized`.
   - Zapamiętać aktualnego Firebase User i stabilny account identity bez aktywowania Firestore.
   - Zbudować kontrole stale async result, zmian account/household i cleanup.
   - Zależność: T-50 i T-31a.
2. **Shared snapshot i trwałość**
   - Wprowadzić dedykowany Dexie snapshot products/categories niezależny od personal local repository.
   - Zapisować snapshot tylko z serwerowo potwierdzonych danych i wiązać go z account/household.
   - Zapisywać `accountId`, `householdId` i `lastConfirmedAt` na immutable confirmed snapshot.
   - Nie edytować snapshotu offline operationami; local intent pozostaje w household-scoped outboxie i jest projektowany nad snapshotem.
   - Po acknowledged synchronization aktualizować snapshot ze stanu serwerowego i usuwać tylko zakończone operations.
   - Zależność: Faza 1.
3. **Recovery repozytorium i subskrypcji**
   - Po potwierdzonej autoryzacji stworzyć nowe repozytorium jedynie dla bieżącego account/household.
   - Offline aktywować shared-offline data source tylko dla matching account/household snapshot.
   - Chronić poprzednie subskrypcje i dane przed opóźnionymi wynikami inicjalizacji.
   - Przy zmianie auth/repozytorium nie kopiować Dexie ani nie uruchamiać migracji.
   - Zależność: Faz 1–2.
4. **Sieć i gating outboxa**
   - Dodać jawne zdarzenia browser `online`/`offline` jako hint oraz osobny retry authorization.
   - Nie interpretować browser connectivity jako potwierdzenia Firebase.
   - Wznowić outbox dopiero po `authorized`; projekteować intent nad snapshotem.
   - Po autoryzacji reconcile snapshot/server, zachować konflikty rewizji i retry idempotentny.
   - Zależność: Faz 1–3 oraz T-42, T-45 i T-46.
5. **Offline shared-data i izolacja**
   - Zachować `accountId` i `householdId` w każdej operacji oraz odrzucić operacje po zmianie sesji.
   - Blokować pokazanie/operowanie snapshotem po account switch, logout i definitywnym deny.
   - Nie włączać trwałego Firestore cache ani migracji bez osobnego zadania i zgody.
   - Zależność: Faz 1–4 oraz T-34a.
6. **Testy regresji i dwa urządzenia**
   - Offline startup, auth restoration, temporary network, definitive denial, reconnect, reload, account/household switch i isolation.
   - Create/edit/delete, create→edit/delete, edit→delete, concurrent conflict, restart pending operations i stale snapshot.
   - Unit/RTL dla state transitions; Emulator Suite dla getDocFromServer i snapshotów; manualny test dwóch urządzeń.
   - Zależność: T-49 oraz Faz 1–5.

Największe ryzyka: automatyczne tworzenie kolejnego repository po state race, mylenie `getDocFromServer` unavailable z deny, wysłanie pending operation do innego household i ujawnienie danych poprzedniej sesji. Te ryzyka są blokujące dla implementacji; nie powinny być obejściem przez ręczny refresh.

### Kolejność nowych zadań

1. T-43 (duplikaty) i T-44 (walidacja formularza) są niezależne i mogą być realizowane równolegle.
2. T-45 ustanawia rewizję produktu i atomowe wykrywanie konfliktów.
3. T-46 zależy od T-45 i dodaje trwałą kolejkę offline oraz rewalidację stanu serwera po reconnect.
4. T-47 zależy od T-45 i T-46 i dostarcza UI rozwiązywania konfliktów.

## 9. Strategia testów

- Jednostkowe: sortowanie, grupowanie, reset, import, normalizacja, duplikaty, sumowanie i konwersje.
- Komponentowe: dodawanie, edycja, Toast pojedynczy (zastępowanie, X, timeout, restore).
- Repozytoria: zgodność kontraktu Dexie/Firestore, mapowanie Timestamp, błędy, subskrypcje i cleanup.
- Testy konfliktów:
  - zmiana różnych lub tych samych pól przez dwa klienty tworzy konflikt, jeśli bazowa rewizja jest stara;
  - stale write nie może zastąpić nowszej wersji;
  - kolejne normalne edycje z aktualną rewizją są zapisywane;
  - pending edit offline przetrwa reload i zostanie ponownie zweryfikowane po reconnect;
  - decyzja UI zachowuje serwerową i lokalną wersję oraz nie zapisuje bez atomowej rewalidacji;
  - ponowne snapshoty nie uruchamiają automatycznego scalania duplikatów;
  - potwierdzone scalenie aktualizuje wybrany dokument i soft-deletes drugi.
- Migracja:
  - pusta lista;
  - tylko kategorie;
  - produkty i soft-deleted;
  - >500 operacji;
  - awaria w środku migracji i wznowienie;
  - ponowienie nie sumuje ponownie ilości;
  - źródło Dexie pozostaje niezmienione.
- Security Rules: dwa dozwolone konta, konto spoza allowlisty, niezweryfikowane konto, obce gospodarstwo, brak auth.
- Ręcznie: dwa urządzenia, online/offline, wylogowanie i ponowne logowanie, brak przecieku danych.

## 10. Workflow z Copilotem

1. Tryb Agent w Copilot Chat.
2. Pracuj po jednym zadaniu z `docs/tasks.md`.
3. Najpierw poproś o analizę aktualnego kodu i plan zmian; niech Copilot poczeka na akceptację.
4. Nie implementuj przyszłych zadań „przy okazji”.
5. Po zmianach: `npm run lint`, `npm run typecheck`, `npm test` i testy emulatora, jeśli dotyczą Firebase.
6. Przejrzyj diff i aktualizuj status zadania tylko po spełnieniu Definition of Done.
7. Dokumentacja ma odzwierciedlać rzeczywisty kod i konfigurację, nie planowany stan.

## 11. Wdrożenie

- GitHub → Cloudflare Pages (`npm run build`, output `dist`).
- W hostingu skonfigurować wyłącznie wymagane `VITE_FIREBASE_*` wartości konfiguracyjne Firebase.
- Nie dodawać `VITE_FIREBASE_ALLOWED_EMAIL_1/2`; allowlista jest w `config/access.allowedEmails` i egzekwowana przez Rules.
- Domena musi być dodana do Firebase Auth Authorized domains.
