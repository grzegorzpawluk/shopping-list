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

## 11. Zasady zmian architektonicznych

Przed zmianą kontraktu repozytorium, modelu danych, autoryzacji, strategii offline/cache lub migracji:
1. prześledź aktualny przepływ danych w kodzie;
2. sprawdź wszystkie implementacje interfejsu i jego użycia;
3. sprawdź testy i zależności;
4. określ wpływ na Dexie, Firestore, PWA i istniejące dane;
5. przedstaw plan i poczekaj na akceptację, jeśli zmiana jest przekrojowa lub ryzykowna.

Po zaakceptowanej zmianie aktualizuj istniejące dokumenty SDD w odpowiednich miejscach. Nie utrzymuj drugiej kopii wymagań w tym pliku.
