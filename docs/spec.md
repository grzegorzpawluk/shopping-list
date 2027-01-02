# Specyfikacja: Lista zakupów (SDD)

Plik: `docs/spec.md` · Status: v1.3 · Odpowiada na pytanie **CO** budujemy.

## 1. Cel

Szybka, wygodna lista zakupów na telefon (PWA), działająca offline, z miesięcznym resetem i współdzieleniem listy z żoną w czasie rzeczywistym.

## 2. Użytkownicy

- Właściciel i żona. Oboje korzystają głównie na telefonie, często w sklepie (jedna ręka, słaby zasięg).

## 3. Poza zakresem (non-goals)

Ceny i budżet, skanowanie kodów, wiele list, powiadomienia push, aplikacja natywna, współdzielenie z więcej niż jednym gospodarstwem.

## 4. Historyjki użytkownika

- U1: Dodaję produkt z ilością i jednostką, żeby wiedzieć, ile kupić.
- U2: Przypisuję produkt do kategorii, żeby lista odpowiadała układowi sklepu.
- U3: W sklepie odznaczam kupione produkty, żeby widzieć, co zostało.
- U4: Sortuję i grupuję listę na różne sposoby.
- U5: Na początku miesiąca resetuję listę jednym działaniem.
- U6: Żona widzi i edytuje tę samą listę na swoim telefonie.
- U7: Lista działa bez internetu.

## 5. Wymagania funkcjonalne

Priorytet: **M** = MVP, **S** = synchronizacja, **N** = nice to have.

| ID | Wymaganie | Pri |
|---|---|---|
| FR-1 | Dodanie produktu: nazwa (wymagana), ilość (domyślnie 1), jednostka, kategoria (domyślnie „Inne”). | M |
| FR-1a | Wykrywanie możliwych duplikatów po znormalizowanej nazwie i lokalnej podobieństwa; przy dodawaniu i zmianie nazwy aplikacja proponuje wybór, nigdy nie scala ani nie blokuje samoczynnie. | M |
| FR-2 | Edycja i usunięcie produktu (soft delete, możliwość cofnięcia przez pojedynczy Toast przez ok. 5 s). | M |
| FR-3 | Zmiana ilości przyciskami +/− bez wchodzenia w edycję. | M |
| FR-4 | Odznaczanie „kupione” jednym tapnięciem; kupione wizualnie wyszarzone i przekreślone. | M |
| FR-5 | Kategorie: domyślny zestaw + dodawanie, zmiana nazwy, usuwanie, zmiana kolejności. | M |
| FR-6 | Widok pogrupowany wg kategorii (zwijane sekcje, licznik „kupione/wszystkie”). | M |
| FR-7 | Sortowanie wg kategorii (domyślnie; produkty w kategorii po nazwie rosnąco), po nazwie rosnąco/malejąco lub po czasie dodania rosnąco/malejąco. Sortowanie kategoriami grupuje produkty według kategorii; sortowanie nazwą lub czasem ukrywa kategorie i porządkuje wszystkie produkty globalnie. Kupione zawsze na dole listy lub swojej grupy. | M |
| FR-8 | Filtr: wszystkie / do kupienia / kupione; wyszukiwanie po nazwie. | M |
| FR-9 | Pole `recurring` („stały produkt”) dostępne przy tworzeniu i edycji. | M |
| FR-10 | „Nowy miesiąc”: tryb A — odznacz wszystko; tryb B — odznacz stałe i usuń jednorazowe. Potwierdzenie i cofnięcie przez ok. 5 s. | M |
| FR-11 | Eksport listy do JSON i import z walidacją schematu. | M |
| FR-12 | Autouzupełnianie nazw z historii z auto-przypisaniem ostatniej kategorii/jednostki; podpowiedź wskazuje istniejący produkt zamiast tworzyć duplikat. | N |
| FR-13 | Działanie offline, instalacja jako PWA. | M |
| FR-14 | Logowanie Google; niezalogowany użytkownik korzysta z lokalnego `DexieRepository`, a zalogowany i uprawniony — z `FirestoreRepository`. | S |
| FR-15 | Jedno prywatne gospodarstwo: członkostwo wyłącznie dla dwóch dozwolonych, zweryfikowanych adresów e-mail. | S |
| FR-16 | Zmiany synchronizują się w czasie rzeczywistym; Firestore kolejkuje zmiany offline; Dexie i Firestore nigdy nie zapisują jednocześnie jako aktywne repozytoria. | S |
| FR-17 | Świadoma migracja listy lokalnej do gospodarstwa po zgodzie użytkownika; brak automatycznej migracji i brak kopiowania Firestore do Dexie przy wylogowaniu. | S |
| FR-18 | Stabilne operacje zapisów: każda kończy stan zapisywania po sukcesie lub błędzie, blokuje wielokrotne wywołanie i nie zamyka formularza przed potwierdzonym sukcesem. | M |
| FR-19 | Obsługa konfliktów synchronizacji: każda konkurencyjna edycja tego samego produktu jest konfliktem; pełny zapis musi być rewidowany atomowo i nigdy nie może zastąpić stalej wersji serwerowej bez jawnej decyzji użytkownika. | S |
| FR-20 | Duplikaty powstałe równolegle na urządzeniach mogą istnieć chwilowo; aplikacja wykrywa je po synchronizacji i proponuje użytkownikowi scalenie. Automatyczne scalenie duplikatów po synchronizacji nie jest wymagane. | S |
| FR-21 | Pierwsze zasilenie gospodarstwa: domyślne kategorie są tworzone, gdy gospodarstwo nie ma jeszcze kategorii; lokalne produkty i kategorie są przenoszone wyłącznie przez potwierdzoną migrację Dexie → Firestore. | S |
| FR-22 | Formularze produktów pokazują walidację pola w miejscu, z czerwonym obramowaniem, czytelnym komunikatem, dostępnością i stabilnym układem mobilnym. | M |
| FR-23 | Konflikt edycji produktu pokazuje wersję serwerową i oczekującą wersję użytkownika oraz umożliwia jawne zachowanie jednej lub ręczne połączenie wartości z ponowną atomową weryfikacją rewizji. | S |
| FR-24 | Uruchomienie PWA offline rozróżnia stan logowania, trwałą sesję, oczekiwanie na autoryzację i potwierdzony brak dostępu; poprzednio autoryzowany użytkownik może odtworzyć ostatni lokalny snapshot właściwego gospodarstwa po restarcie PWA. Błąd sieci nie powoduje automatycznego przejścia na trwałą sesję lokalną jako definitywnego wylogowania. Po powrocie sieci aplikacja automatycznie ponawia weryfikację dostępu i synchronizację bez odświeżania strony, ale synchronizacja uruchamia się dopiero po potwierdzeniu serwerowym. Dane osobiste i współdzielone pozostają izolowane, a Dexie nie jest kopiowany do gospodarstwa bez świadomej migracji. | S |

## 6. Kryteria akceptacji

### FR-24 — Offline startup i recovery

- Start aplikacji z aktywną, trwałą sesją Firebase offline nie może być interpretowany jako brak użytkownika ani jako potwierdzona odmowa dostępu.
- Jeśli sesja Firebase jest znana, a serwerowa weryfikacja `users/{uid}` i członkostwa nie może zostać wykonana, aplikacja może lokalnie przywrócić matching shared snapshot i household-scoped outbox, lecz nie aktywuje remote `FirestoreRepository` ani nie transmituje pending operations.
- Lokalne dostęp do snapshotu i zapis outboxa nie są potwierdzeniem bieżącej autoryzacji.
- Po zadziałaniu przeglądarkowego zdarzenia `online` aplikacja ponawia weryfikację dostępu bez wymagania odświeżenia strony.
- Dopiero po serwerowym potwierdzeniu `email_verified`, allowlisty i członkostwa aplikacja aktywuje `FirestoreRepository` dla właściwego `accountId` i `householdId`.
- Błąd sieciowy lub techniczny nie musi zostawiać użytkownika zalogowanego w Firestore, ale nie może oznaczać go jako `unauthorized`.
- Połączenie przeglądarki nie jest dowodem dostępności Firebase. Firebase może pozostać niedostępne i musi zostać obsłużone przez ponowienie/autoryzację oraz stan synchronizacji, bez czerwonego stanu offline wywodzonego z domysłu.
- Dla wcześniej zalogowanej sesji współdzielonej aplikacja może korzystać z lokalnie dostępnych danych Dexie/outboxa i nie może automatycznie zastąpić ich danymi lokalnymi lub innym gospodarstwem.
- Lokalne dane użytkownika bez sesji nie są automatycznie mergowane ani migrowane do Firestore.
- Oczekujące operacje zachowują stabilny identyfikator operacji, `accountId`, `householdId`, bazową wersję i kolejność; ponowienie po reconnect nie może wysłać ich do niewłaściwego gospodarstwa.
- Dane listy współdzielonej są projektowane jako dedykowany snapshot gospodarstwa, oddzielony od osobnego `DexieRepository`.
- Snapshot jest kojarzony z dokładnym `accountId` i `householdId`, może przetrwać zamknięcie PWA i zawierać ostatni stan potwierdzony przez serwer, `lastConfirmedAt` oraz metadane owner scope.
- Snapshot jest immutable confirmed base: lokalna edycja nie nadpisuje ani nie zmienia potwierdzonych wartości snapshotu.
- Outbox reprezentuje lokalnie zamierzone, niepotwierdzone zmiany i zachowuje każdy operation stabilnie identyfikowalny; równoległe zmiany tego samego produktu zachowują istniejącą politykę rewizji i konfliktów.
- Widok offline jest wyznaczany jako `ostatni potwierdzony shared snapshot + matching household-scoped pending outbox operations`; outbox nie zastępuje snapshotu i nie może służyć jako jedyne źródło rekonstrukcji pełnej listy.
- Pending operation jest rzutowane nad odpowiednim produktem snapshotu; create, edit i soft delete pozostają osobno identyfikowalne i trwałe po restarcie PWA.
- Po pomyślnej synchronizacji potwierdzony snapshot może zostać zastąpiony stanem serwerowym, a zakończone operation są usuwane z outboxa. Nieusunięte konflikty pozostają w outboxie i wymagają jawnej decyzji.
- Tworzenie, edycja i soft delete nie mogą zostać wysłane do serwera przed ponowną serwerową weryfikacją autoryzacji.
- Po powrocie sieci aplikacja najpierw weryfikuje autoryzację, następnie scala oczekujące operacje ze świeżym stanem serwera zgodnie z rewizją i ochroną konfliktów.
- Występujący po ponownym połączeniu wynik `permission-denied` lub równoważna definitywna odmowa serwerowa blokuje shared snapshot na warstwie danych aplikacji, nie tylko w UI; zatrzymuje synchronizację i nie transmituje żadnych pending operations.
- Pending operations po definitywnej odmowie pozostają izolowane od personal local data i nie mogą zostać wysłane przez inne konto.
- Opróżnienie lub dalsze recovery oczekujących operations wymaga jawnego, autoryzowanego procesu; aplikacja nie scala ich automatycznie z local-only data.
- W przypadku błędu sieciowego lub technicznego aplikacja może nadal prezentować ostatni shared snapshot jako stale/offline i retryuje weryfikację później.
- Podczas offline nie można rozstrzygnąć, czy pozwolenie lub członkostwo zostały odwołane; ograniczenie musi być jawnie traktowane jako możliwe ryzyko.

### FR-5 — Kategorie

Domyślny zestaw zawiera: Warzywa i owoce, Pieczywo, Nabiał, Mięso i ryby, Produkty suche, Konserwy i przetwory, Napoje, Chemia i higiena oraz Inne. „Inne” nie można usunąć; usunięcie innej kategorii przenosi jej aktywne produkty do „Inne”.

### FR-1a — Duplikaty w jednym urządzeniu

- Normalizacja nazwy jest deterministyczna i lokalna: trim → małe litery → zwinięte spacje → Unicode normalization → usunięte znaki diakrytyczne i ł → usunięcie emoji oraz dekoracyjnych symboli; nie usuwa się słów, przy których istnieje ryzyko utraty znaczenia.
- Występują dwa poziomy sugestii: dokładny wynik normalizacji oraz lokalny mechanizm podobieństwa dla nazw o wspólnym rdzeniu lub dodatkowej informacji zakupowej.
- Przykłady docelowe: `pomarańcze`, `POMARAŃCZE`, `pomarańcze 🍊` są równoważnymi propozycjami; `masło` i `masło jeśli na promocji` mogą być duplikatem, ale pozostają osobnymi produktami do decyzji użytkownika.
- Oryginalna nazwa wpisanego produktu nigdy nie jest automatycznie zmieniana ani skracana.
- Zawsze pokazuje się decyzję „użyj istniejącego” albo „dodaj osobno”; dokładne dopasowanie po normalizacji również jest tylko sugestią.
- Funkcja działa offline i nie wywołuje API, modelu AI ani płatnej usługi.
- Ta sama jednostka: ilości sumują się.
- g↔kg i ml↔l są przeliczane do jednostki istniejącego produktu.
- Jednostki niewspółmierne (np. szt. i kg): nie sumują się; dialog oferuje dodanie osobno albo anulowanie.
- Duplikat kupiony może zostać przywrócony (`checked=false`) z nową ilością.
- Produkt z `deletedAt != null` nie jest aktywnym duplikatem.
- Przy zmianie nazwy w edycji wykrycie duplikatu proponuje scalenie. Po zatwierdzeniu rekord źródłowy jest aktualizowany, a drugi soft-deleted zgodnie z logiką istniejącej aplikacji.

### FR-2 — Cofanie usunięcia

- Po usunięciu aktywnego produktu pojawia się **jeden** Toast w prawym górnym rogu, poza przewijaną listą.
- Toast zawiera nazwę produktu, akcję „Przywróć”, X i pasek odliczający ok. 5 s.
- Kolejne usunięcie zastępuje poprzedni Toast. Poprzedni produkt pozostaje usunięty; nie jest automatycznie przywracany.
- X lub timeout zamyka Toast, ale nie przywraca produktu.
- „Przywróć” aktualizuje istniejący soft-deleted rekord, zachowując ID i pozostałe właściwości.
- Timer jest czyszczony przy zamknięciu, przywracaniu, zastąpieniu i odmontowaniu. Wielokrotne kliknięcie nie wykonuje wielokrotnego zapisu.
- Błąd przywracania jest jawnie pokazany; Toast pozostaje dostępny do ponowienia.
- Toast uwzględnia safe area, ma cele dotykowe min. 44 px, live region i `prefers-reduced-motion`.

### FR-4 — Odznaczanie

Zmiana stanu jest widoczna docelowo w czasie poniżej 100 ms i trwała po odświeżeniu.

### FR-7 — Sortowanie

- Domyślne sortowanie wg kategorii pokazuje sekcje w ich kolejności; produkty w sekcji są po nazwie rosnąco; kupione na dole kategorii.
- Sortowanie nazwą lub czasem ukrywa nagłówki kategorii i sortuje globalnie.
- Przy sortowaniu globalnym kupione są na dole całej listy; kierunek sortowania dotyczy osobno produktów kupionych i niekupionych.

### FR-9 — Stały produkt

Pole „Stały produkt” jest dostępne przy tworzeniu i edycji. W formularzu tworzenia wybór pozostaje ustawiony dla kolejnych produktów dodawanych bez zamknięcia modala.

### FR-10 — Nowy miesiąc

W trybie B produkty `recurring` otrzymują `checked=false`, pozostałe są soft-deleted. Cofnięcie przywraca stan sprzed resetu.

### FR-11 — Import/eksport

Niepoprawny import nie modyfikuje danych i pokazuje błąd. Import pyta: zastąp / scal. Scalanie działa według FR-1a bez dialogów duplikatów.

### FR-13 — PWA

Aplikację można zainstalować jako PWA z ikonami 192×192, 512×512 i maskable. Favicon jest zgodny z ikoną PWA: biały koszyk na niebieskim tle `#1d4ed8`. Zestaw faviconów: `favicon.ico`, `favicon.svg`, `favicon-16x16.png`, `favicon-32x32.png`, `apple-touch-icon.png` (180×180). Po pierwszym załadowaniu aplikacja uruchamia się offline; aktualizacja service workera jest proponowana użytkownikowi.

### FR-14 — Uwierzytelnienie i wybór repozytorium

- Niezalogowany użytkownik zawsze działa na `DexieRepository`, bez wymogu połączenia z Firebase.
- Zalogowany użytkownik przechodzi do `FirestoreRepository` dopiero po potwierdzeniu `email_verified`, dokładnego dopasowania adresu do allowlisty oraz członkostwa w gospodarstwie.
- Konto spoza allowlisty lub z niezweryfikowanym e-mailem nie uruchamia repozytorium Firestore i nie uzyskuje dostępu do danych gospodarstwa. Aplikacja wyświetla czytelny komunikat i kończy sesję zgodnie z przyjętym przepływem bezpieczeństwa.
- Każde rozpoczęcie logowania Google umożliwia wybór konta. Po odmowie dostępu z powodu allowlisty lub braku uprawnień aplikacja wyświetla tytuł „Brak dostępu do wspólnej listy” i treść: „To konto Google nie ma uprawnień do korzystania ze wspólnej listy zakupów. Możesz nadal korzystać z aplikacji w trybie lokalnym na tym urządzeniu. Jeśli uważasz, że to pomyłka, skontaktuj się z administratorem aplikacji.” Komunikat pozostaje widoczny po automatycznym wylogowaniu. Użytkownik może zamknąć komunikat, kontynuować w Dexie albo ponowić logowanie, aby wybrać inne konto. Błędy sieciowe i techniczne nie są przedstawiane jako odmowa uprawnień.
- Brak dokumentu użytkownika, nieprawidłowe `householdId`, brak członkostwa lub `permission-denied` oznaczają odmowę dostępu. Błąd sieciowy, `unavailable` i inne błędy techniczne weryfikacji nie wylogowują użytkownika; do czasu potwierdzenia uprawnień pozostaje aktywny tryb lokalny.
- Allowlista jest przechowywana w Firestore w `config/access.allowedEmails` i egzekwowana przez Security Rules. Klient nie odczytuje bezpośrednio tego dokumentu, jeśli reguły odmawiają takiego odczytu. Nie używa się `VITE_FIREBASE_ALLOWED_EMAIL_1/2` ani innych frontendowych sekretów/duplikatów allowlisty.
- Samo pozytywne zalogowanie Google nie wystarcza do aktywacji repozytorium współdzielonego.

### FR-15 — Gospodarstwo i członkostwo

- Docelowo aplikacja obsługuje jedno gospodarstwo.
- Członkowie są reprezentowani dokumentami `households/{householdId}/members/{uid}`.
- Powiązanie użytkownika z gospodarstwem znajduje się w `users/{uid}.householdId`.
- Dostęp jest potwierdzany przez Security Rules, niezależnie od UI.
- Nie wolno uznać ręcznego utworzenia dokumentów w Firebase Console za implementację ekranów tworzenia gospodarstwa, zaproszeń lub dołączania w aplikacji.
- W aktualnym etapie gospodarstwo i członkostwo zostały skonfigurowane ręcznie w konsoli. Automatyczne zaproszenia/kody i samodzielny join flow pozostają poza zakresem implementacji T-34, dopóki nie zostaną osobno zaplanowane.

### FR-16 — Realtime, offline i wybór repozytorium

- Nie ma osobnego przełącznika trybu lokalnego i współdzielonego.
- Wybór repozytorium wynika ze stanu logowania, allowlisty i członkostwa.
- Przełączenie repozytorium jest kontrolowane: najpierw zatrzymuje stare subskrypcje, a dopiero po poprawnej inicjalizacji nowego źródła pokazuje jego dane.
- Brak internetu, błąd zapisu lub oczekujące operacje nie mogą powodować cichej utraty ani ukrycia danych. Jeśli bezpieczeństwa przełączenia nie można potwierdzić, aplikacja blokuje przełączenie lub pokazuje ostrzeżenie z bezpieczną możliwością anulowania.
- Firestore używa mechanizmów offline SDK i realtime snapshots; Dexie zachowuje lokalną pracę offline.
- Nagłówek pokazuje zwięzły status aktywnego repozytorium. Tryb Dexie wyświetla „Tryb lokalny”; współdzielony tryb pokazuje „Zsynchronizowano” wyłącznie po otrzymaniu serwerowych snapshotów produktów i kategorii bez oczekujących zapisów. Oczekujące zapisy mają osobny status, a brak potwierdzenia serwera pozostaje stanem synchronizacji, nie sukcesem.
- Gdy przeglądarka zgłasza utratę sieci przez zdarzenie `offline`, stan offline ma pierwszeństwo nad synchronized i synchronizing. Zmiana sieci do `online` jest natychmiast uwzględniana w nagłówku, ale nie jest jednoznacznym potwierdzeniem dostępności Firebase.
- `navigator.onLine` i `fromCache` są tylko sygnałami pomocniczymi; nie mogą samodzielnie deklarować utraty ani przywrócenia połączenia Firebase. Brak potwierdzonych snapshotów może dawać synchronizing/pending/error zgodnie z architekturą, bez niepotwierdzanej czerwonej etykiety offline.
- Szczegóły statusu pokazują tryb, status, oczekujące zmiany i ostatni moment, w którym klient zaobserwował potwierdzone snapshoty. Ten czas jest lokalnym czasem obserwacji, a nie serwerowym znacznikiem czasu.
- Firestore Web SDK nie udostępnia publicznego, wiarygodnego stanu połączenia. `fromCache` ani `navigator.onLine` same w sobie nie dowodzą utraty łączności; bez potwierdzonego sygnału nie pokazuj „Brak połączenia” i pozostaw stan synchronizacji niepotwierdzony.
- Dane gospodarstwa nie mogą zostać pokazane użytkownikowi lub gospodarstwu, do którego nie należą. Cache Firestore nie jest granicą bezpieczeństwa — dostęp serwerowy nadal kontrolują Rules.
- Weryfikacja nowej sesji odczytuje dokument użytkownika i członkostwo z serwera, nie z cache. Przed wylogowaniem aplikacja czeka na zakończenie trwających operacji repozytorium i potwierdzenie zapisów Firestore; jeśli synchronizacja nie może zostać potwierdzona, wylogowanie nie następuje. Użytkownik może anulować oczekiwanie.
- Aplikacja nie włącza trwałego cache Firestore. Po wylogowaniu subskrypcje są odpinane, widok przełącza się na Dexie, a dane Firestore nie są kopiowane ani jawnie usuwane z cache SDK.

### FR-17 — Migracja Dexie → Firestore

- Migracja jest dostępna po zalogowaniu i potwierdzeniu uprawnień.
- Migracja nie uruchamia się automatycznie.
- Przed wykonaniem pokazuje podsumowanie liczby kategorii i produktów (w tym soft-deleted) oraz wymaga potwierdzenia.
- Dane lokalne pozostają w Dexie; migracja jest kopiowaniem/scalaniem, a nie przeniesieniem destrukcyjnym.
- Scalenie rozpoznaje zgodne ID, a następnie aktywne duplikaty według `normalizeName`. Reguły sumowania ilości wynikają z FR-1a. Konflikty między już istniejącymi dokumentami rozwiązywane są według FR-19.
- Błąd częściowy nie usuwa ani nie modyfikuje źródłowych danych Dexie. Użytkownik otrzymuje informację o wyniku i może bezpiecznie ponowić migrację.
- Migracja jest idempotentna: ponowienie nie może tworzyć nowych kopii tych samych dokumentów ani ponownie dodawać ilości, które zostały już skutecznie zapisane. W tym celu należy zapisać/wyliczyć postęp migracji lub stosować deterministyczne identyfikatory operacji i porównanie danych.
- Duże migracje są dzielone na porcje. Żaden pojedynczy Firestore WriteBatch nie może przekraczać 500 operacji. Należy pozostawić margines na operacje pomocnicze i kontrolować limit również dla innych operacji zbiorczych.

### FR-18 — Stabilność zapisów

Operacje produktów, kategorii, resetu, importu, migracji i scalania obsługują sukces, błąd i wielokrotne wywołanie bez pozostawienia stanu `saving`.

### FR-19 — Strategia konfliktów

- Każda modyfikacja istniejącego produktu odczytuje bazową wersję w chwili rozpoczęcia edycji i zapisuje pełny produkt jako operację sprawdzającą oczekiwaną rewizję.
- Współbieżna edycja dwóch użytkowników jest konfliktem niezależnie od tego, czy zmieniają to samo czy inne pola.
- Konflikt rozwiązuje się tylko po podjęciu decyzji przez użytkownika; aplikacja nie scala różnych pól stalej wersji automatycznie.
- Porównanie rewizji i zapis muszą być atomowe po stronie serwera (docelowo transakcja Firestore lub równoważny mechanizm). Porównanie po stronie klienta i zwykły `updateDoc` jest niewystarczające.
- Przyjęta rewizja jest zwiększana tylko dla zaakceptowanego zapisu; stale write nie może zastąpić nowszej wersji.
- Dopuszcza się zachowanie `updatedBy` i metadanych diagnostycznych, ale nie są one sposobem rozwiązywania konfliktu.
- Implementacja musi uwzględniać Security Rules, kompatybilność z aktualnym `ListRepository`, tworzenie i usuwanie produktu.
- Istniejący zapis częściowy może być użyty tylko wtedy, gdy jednocześnie spełnia atomowy test rewizji i nie próbuje obejść konfliktu.

### FR-20 — Duplikaty między urządzeniami

- Nazwa nie jest unikalnym kluczem dokumentu Firestore.
- Każdy nowo dodany produkt otrzymuje stabilne, losowe UUID wygenerowane po stronie klienta; ten sam produkt dodany offline na dwóch urządzeniach może utworzyć dwa dokumenty.
- Po synchronizacji aplikacja wykrywa aktywne duplikaty według `normalizeName`.
- Aplikacja pokazuje propozycję scalenia i pozostawia decyzję użytkownikowi.
- Nie wykonuje się automatycznego scalenia po każdym snapshotcie, ponieważ mogłoby ono zaskoczyć użytkownika, sumować ilości niezamierzenie lub konkurować z edycją.
- Zatwierdzone scalenie jest operacją kontrolowaną i atomową w obrębie odpowiedniej partii: aktualizuje wybrany produkt, a drugi soft-deletes. W przypadku wielu dokumentów operacja jest dzielona na bezpieczne porcje.
- Duplikaty o niewspółmiernych jednostkach nie sumują ilości; użytkownik może pozostawić je osobno.

### FR-21 — Pierwsze zasilenie Firestore i kategorie

- Nowe gospodarstwo bez kategorii otrzymuje domyślny zestaw kategorii.
- Inicjalizacja kategorii musi być idempotentna i odporna na uruchomienie na dwóch urządzeniach. Należy używać deterministycznych ID dla kategorii systemowych lub transakcyjnego/warunkowego tworzenia, aby nie powstały kopie.
- Produkty nie są automatycznie pobierane z Dexie ani automatycznie wysyłane do Firestore przy pierwszym logowaniu.
- Produkty i lokalne kategorie użytkownika trafiają do gospodarstwa dopiero przez świadomie uruchomioną migrację FR-17.
- Jeśli użytkownik nie chce migrować danych, korzysta z istniejącej listy gospodarstwa; lokalne dane Dexie pozostają lokalne.
- Kolejne tworzenie, edycja i soft delete produktów po aktywacji `FirestoreRepository` są najpierw utrwalane lokalnie i synchronizowane w tle. Kategorie zachowują istniejącą strategię repozytorium.

### FR-16a — Offline i oczekujące operacje edycji

- Użytkownik może kontynuować edycję listy bez połączenia.
- Tworzenie, edycja i soft delete produktu są najpierw utrwalane lokalnie i natychmiast odzwierciedlane w UI. Modal nie czeka na dostępność Firestore i zamyka się po sukcesie lokalnej transakcji.
- Każda trwała operacja ma stabilny identyfikator, konto, gospodarstwo, kolejność i zamierzone zmiany. Operacje tworzenia i edycji mogą przetrwać reload oraz restart przeglądarki.
- Oczekujące edycje produktu są zachowywane trwało i mogą przetrwać przeładowanie aplikacji.
- Każda oczekująca edycja rejestruje bazową rewizję produktu oraz zamierzone zmiany.
- Kilka lokalnych edycji tego samego produktu z tą samą bazową rewizją jest składana w jeden pending state z końcową zamierzoną wartością.
- Ciągi Create→Edit, Create→Delete, Edit→Delete i Delete→Recreate zachowują odpowiednią tożsamość i kolejność; Create→Delete nie wysyła niepotrzebnego tworzenia.
- Przy ponownym połączeniu operacja jest ponawiana bez powtórnego zastosowania i bez atomowego obejścia kontroli rewizji.
- Konflikt po rewalidacji serwera zachowuje zarówno nową wersję serwerową, jak i lokalną wersję użytkownika; żadna nie jest cicho tracona.
- Oczekujące operacje są izolowane przez konto i gospodarstwo i nie mogą ujawnić danych po zmianie sesji.
- Tylko jawne potwierdzenie użytkownika może odrzucić lub zastąpić jego oczekującą zmianę.

### FR-22 — Inline validation formularza produktu

- Nazwa pusta i niepoprawna ilość otrzymują osobny komunikat bezpośrednio pod odpowiednim polem.
- Niepoprawne pola mają czerwone obramowanie i odpowiednio ustawione `aria-invalid` oraz `aria-describedby`.
- Jeśli kilka pól jest niepoprawnych, wszystkie ich błędy są widoczne jednocześnie.
- Korekta pola usuwa lub aktualizuje jego błąd; wynikowe dane formularza nie są tracone.
- Błędy pozostają czytelne przy otwartej klawiaturze, bez przewidywania, że widoczny jest tylko generalny komunikat u dołu modala.

### FR-23 — UI rozwiązywania konfliktów produktu

- Konflikt prezentuje wersję serwerową, oczekującą wersję użytkownika i różnice między nimi.
- Widoczna jest nazwa produktu oraz istotne pola: nazwa, ilość, jednostka, kategoria, kupione i stały.
- Użytkownik może zachować wersję serwerową, zastosować swoją wersję po ponownym atomowym sprawdzeniu lub ręcznie połączyć wartości i zapisać nową wersję.
- Zachowanie własnej wersji nie może obejść kolejnego testu rewizji serwerowej.
- Interfejs obsługuje wiele konfliktów czytelnie i nie blokuje niezwiązanych operacji bez potrzeby.

## 7. Model danych

### Model domenowy TypeScript

```ts
type Unit = 'szt' | 'kg' | 'g' | 'l' | 'ml' | 'opak'

interface Item {
  id: string // UUID; odpowiada ID dokumentu Firestore
  name: string
  qty: number // > 0
  unit: Unit
  categoryId: string
  checked: boolean
  recurring: boolean
  createdAt: number // Unix ms w modelu aplikacji
  updatedAt: number // Unix ms w modelu aplikacji
  deletedAt: number | null
}

interface Category {
  id: string // ID dokumentu Firestore
  name: string
  order: number
  updatedAt: number
  deletedAt: number | null
}

interface ExportFile {
  version: 1
  exportedAt: number
  categories: Category[]
  items: Item[]
}
```

### Docelowa struktura Firestore

```text
config/
  access
    allowedEmails: string[]

users/
  {uid}
    householdId: string

households/
  {householdId}
    name: string
    ownerUid: string
    createdAt: Timestamp

    members/
      {uid}
        email: string
        role: "owner" | "member"
        joinedAt: Timestamp

    products/
      {productId}
        name: string
        qty: number
        unit: "szt" | "kg" | "g" | "l" | "ml" | "opak"
        categoryId: string
        checked: boolean
        recurring: boolean
        createdAt: Timestamp
        updatedAt: Timestamp
        deletedAt: Timestamp | null
        revision: number
        updatedBy: string (opcjonalnie)

    categories/
      {categoryId}
        name: string
        order: number
        createdAt: Timestamp
        updatedAt: Timestamp
        deletedAt: Timestamp | null
        isDefault: boolean (opcjonalnie)
```

Zasady:
- Kolekcja nazywa się `products`, nie `items`.
- Jeden produkt = jeden dokument. Nie przechowujemy tablicy produktów w dokumencie gospodarstwa.
- ID dokumentu jest ID produktu/kategorii; nie trzeba powielać `id` w polach dokumentu.
- ID produktów są UUID generowanymi po stronie klienta. ID domyślnych kategorii są deterministyczne i stabilne.
- `createdAt` i `updatedAt` są przechowywane jako Firestore `Timestamp`; `deletedAt` jako `Timestamp | null`. Adapter mapuje je na liczby Unix ms w modelu aplikacji.
- `revision` jest docelowym numerem rewizji kompletnego dokumentu produktu i jest zwiększany atomowo po zaakceptowanym zapisie. Samo dodanie pola bez transakcyjnego sprawdzenia oczekiwanej rewizji nie wystarcza.
- `updatedBy` może służyć diagnostyce i identyfikacji autora ostatniej zmiany.
- Nie tworzymy globalnych blokad nazw ani historii rewizji. Mechanizm rewizji jest rozłączny od historii zmian.
- `categoryId` wskazuje dokument kategorii w tym samym gospodarstwie. Usuwanie kategorii przenosi aktywne produkty do „Inne” i soft-deletes kategorię w jednej kontrolowanej operacji.

### Unikalność nazwy

`normalizeName(name)` jest deterministyczną normalizacją pierwszego etapu: trim → małe litery → zwinięte spacje → normalizacja Unicode → usunięte znaki diakrytyczne i ł → usunięcie emoji/dekoracji bez usuwania znaczących słów. Wartość jest obliczana lokalnie, a nie zapisywana jako klucz unikalności. W drugim etapie lokalny mechanizm podobieństwa może wskazać dodatkową informację, np. `masło jeśli na promocji`, ale nie zastępuje decyzji użytkownika. Współbieżne dodanie może utworzyć chwilowy duplikat zgodnie z FR-20.

### Domyślne kategorie

Warzywa i owoce, Pieczywo, Nabiał, Mięso i ryby, Produkty suche, Konserwy i przetwory, Napoje, Chemia i higiena, Inne. Kategorii „Inne” nie można usunąć.

## 8. UX

- **Ekran główny:** wyszukiwanie, filtr, sortowanie; kategorie domyślnie, płaska lista przy sortowaniu nazwą/czasem; FAB „+” w prawym dolnym rogu.
- **Cofanie usunięcia:** jeden Toast w prawym górnym rogu; nowe usunięcie zastępuje poprzednie powiadomienie.
- **Menu (⋮):** Nowy miesiąc, Kategorie, Eksport/Import, Konto i udostępnianie.
- Mobile-first, min. cele dotykowe 44 px, jasny/ciemny motyw, polski interfejs.
- Formularz tworzenia i edycji używa jednego `ProductFormModal`, z zachowaniem opisanych wcześniej zasad klawiatury, przewijania i zapisu.
- Formularz używa walidacji polowej zgodnie z FR-22: błąd nazwy i ilości nie jest ograniczony do jednego komunikatu u dołu modala i jest widoczny obok pola także przy otwartej klawiaturze.

### Wymagania UI mobile-first

- Wszystkie widoki działają bez poziomego przewijania od 320 px.
- Nazwa produktu ma pierwszeństwo w przestrzeni wiersza; nie nachodzi na ilość ani przyciski.
- Ilość, jednostka i przyciski +/- pozostają czytelne; akcje zachowują cele dotykowe 44 px.
- Kategorie są kompaktowe, z licznikiem kupione/wszystkie i globalnym zwijaniem/rozwijaniem.
- Formularz dodawania jest dostępny wyłącznie w modalu FAB.
- Modal dopasowuje wysokość do viewportu i klawiatury ekranowej; pola przewijają się niezależnie od stałego dolnego rzędu `Zapisz` / `Zamknij`.
- Zapis edycji zamyka modal tylko po sukcesie; błąd pozostawia dane formularza.
- Długie nazwy i kategorie zawijają się lub elastycznie skracają bez utraty akcji.

## 9. Wymagania niefunkcjonalne

- Pierwsze wyświetlenie < 2 s na średnim telefonie; bundle < 250 kB gzip (cel orientacyjny).
- Dane wyłącznie lokalnie (Dexie) lub w prywatnym gospodarstwie (Firestore); brak analityki i trackerów.
- Strict TS, testy logiki i repozytoriów.
- Co najmniej 500 produktów bez sztucznego limitu.
- Poprawny stan przy wielu instancjach korzystających z IndexedDB.
- Operacje wsadowe muszą uwzględniać limity Firestore, błędy częściowe i możliwość bezpiecznego ponowienia.

## 10. Projekt synchronizacji

- Backend: Firebase Auth (Google) + Cloud Firestore.
- Allowlista: `config/access.allowedEmails`, egzekwowana przez Security Rules; brak `VITE_FIREBASE_ALLOWED_EMAIL_1/2`.
- `FirestoreRepository` implementuje `ListRepository` i korzysta z realtime `onSnapshot`.
- Warstwa obserwacji w React nie może zależeć wyłącznie od Dexie `useLiveQuery`; musi subskrybować abstrakcję repozytorium, aby działały zarówno Dexie, jak i Firestore.
- Automatyczny wybór: Dexie dla niezalogowanego; Firestore po uwierzytelnieniu, weryfikacji allowlisty i członkostwa.
- Brak dual-write.
- Offline: Firestore SDK cache i kolejka zapisów; Dexie lokalnie. Zarządzanie cache musi uwzględniać zmianę konta/gospodarstwa.
- Migracja lokalna jest jawna, idempotentna, dzielona na porcje ≤500 operacji na batch i nie usuwa źródła.
- Kategoria systemowa jest inicjalizowana tylko wtedy, gdy brakuje jej w gospodarstwie.
- Konflikty i duplikaty zgodnie z FR-19 i FR-20.
- Reguły Firestore domyślnie deny; dostęp wymaga uwierzytelnienia, `email_verified`, allowlisty i członkostwa.
- Testy Security Rules w Emulator Suite obejmują dozwolone konta, niedozwolone, niezweryfikowane, obce gospodarstwo oraz brak uwierzytelnienia.

### Zachowanie repozytorium i hooków

- Interfejs repozytorium zapewnia odczyt jednorazowy, subskrypcje realtime i operacje zapisu.
- Hooki `useItems` i `useCategories` korzystają z metod `subscribeItems` / `subscribeCategories`, a nie z bezpośredniej obserwacji Dexie.
- `bulkApply` ma jasno określoną semantykę i dzieli duże operacje na bezpieczne partie. Jeśli operacja wymaga atomowości całego zestawu, a przekracza limit batch, nie wolno udawać atomowości — należy zastosować jawny proces etapowy z checkpointami i możliwością wznowienia.
- W Firestore pojedyncza operacja `WriteBatch` nie przekracza 500 zapisów. W praktyce aplikacja powinna używać mniejszego limitu roboczego (np. 400–450), aby pozostawić margines na dodatkowe zapisy i przyszłe pola. Limit dotyczy liczby zapisów w batchu, a nie liczby dokumentów w kolekcji.
- Nie wykonuje się nieograniczonego równoległego zapisu. Migracja zapisuje porcje sekwencyjnie lub z małą kontrolowaną współbieżnością.

## 11. Ryzyka

- Zbyt luźne Rules → testy emulatorowe i domyślne deny.
- Cache Firestore może przechowywać dane lokalnie po wylogowaniu → cache nie jest granicą bezpieczeństwa; wymagane bezpieczne przełączanie i testy zmiany konta.
- Zegar urządzenia i kolejka SDK mogą być niepewne → preferować serwerowe znaczniki czasu dla metadanych i atomową rewizję produktu dla ochrony przed stale write offline.
- Częściowa migracja → idempotencja, checkpointy, zachowanie Dexie.
- Duplikaty offline → chwilowe duplikaty są akceptowane; scalenie proponuje aplikacja.
- Limit 500 zapisów w batchu → dzielenie operacji i testy graniczne.

## 12. Definition of Done (zadanie)

Kryteria akceptacji spełnione, testy przechodzą, lint i typecheck bez błędów, działa na realnym telefonie (jeśli zadanie dotyczy UI/urządzenia), `docs/tasks.md` zaktualizowany. Zadania dokumentacyjne nie wymagają testu na telefonie.
