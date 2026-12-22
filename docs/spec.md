# Specyfikacja: Lista zakupów (SDD)

Plik: `docs/spec.md` · Status: v1.2 · Odpowiada na pytanie **CO** budujemy.

## 1. Cel

Szybka, wygodna lista zakupów na telefon (PWA), działająca offline, z miesięcznym resetem i — w późniejszej fazie — współdzieleniem listy z żoną w czasie rzeczywistym.

## 2. Użytkownicy

- Ja (właściciel) i żona. Oboje korzystają głównie na telefonie, często w sklepie (jedna ręka, słaby zasięg).

## 3. Poza zakresem (non-goals)

Ceny i budżet, skanowanie kodów, wiele list, powiadomienia push, aplikacja natywna, współdzielenie z więcej niż jednym gospodarstwem.

## 4. Historyjki użytkownika

- U1: Dodaję produkt z ilością i jednostką, żeby wiedzieć, ile kupić.
- U2: Przypisuję produkt do kategorii, żeby lista odpowiadała układowi sklepu.
- U3: W sklepie odznaczam kupione produkty, żeby widzieć, co zostało.
- U4: Sortuję i grupuję listę na różne sposoby.
- U5: Na początku miesiąca resetuję listę jednym działaniem.
- U6: Żona widzi i edytuje tę samą listę na swoim telefonie (faza sync).
- U7: Lista działa bez internetu.

## 5. Wymagania funkcjonalne

Priorytet: **M** = MVP, **S** = sync, **N** = nice to have.

| ID    | Wymaganie                                                                                                                                                                                                                                                                                                                                               | Pri |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| FR-1  | Dodanie produktu: nazwa (wymagana), ilość (domyślnie 1), jednostka, kategoria (domyślnie „Inne")                                                                                                                                                                                                                                                        | M   |
| FR-1a | Wykrywanie duplikatów po nazwie (patrz „Unikalność nazwy" w pkt 7): przy dodawaniu i zmianie nazwy produkt o tej samej znormalizowanej nazwie jest traktowany jako ten sam produkt, a ilości się sumują (mleko 1 l + 2 l = 3 l)                                                                                                                         | M   |
| FR-2  | Edycja i usunięcie produktu (usunięcie = soft delete, z możliwością cofnięcia przez pojedynczy Toast przez ~5 s)                                                                                                                                                                                                                                                                             | M   |
| FR-3  | Zmiana ilości przyciskami +/− bez wchodzenia w edycję                                                                                                                                                                                                                                                                                                   | M   |
| FR-4  | Odznaczanie „kupione" jednym tapnięciem; kupione wizualnie wyszarzone i przekreślone                                                                                                                                                                                                                                                                    | M   |
| FR-5  | Kategorie: domyślny zestaw + dodawanie, zmiana nazwy, usuwanie, zmiana kolejności                                                                                                                                                                                                                                                                       | M   |
| FR-6  | Widok pogrupowany wg kategorii (zwijane sekcje, licznik „kupione/wszystkie")                                                                                                                                                                                                                                                                            | M   |
| FR-7  | Sortowanie: wg kategorii (domyślnie; produkty w każdej kategorii po nazwie rosnąco), po nazwie rosnąco/malejąco lub po czasie dodania rosnąco/malejąco. Sortowanie kategoriami grupuje produkty według kategorii; sortowanie nazwą lub czasem ukrywa kategorie i porządkuje wszystkie produkty globalnie. Kupione zawsze na dole listy lub swojej grupy | M   |
| FR-8  | Filtr: wszystkie / do kupienia / kupione; wyszukiwanie po nazwie                                                                                                                                                                                                                                                                                        | M   |
| FR-9  | Pole `recurring` („stały produkt") ustawiane w edycji                                                                                                                                                                                                                                                                                                   | M   |
| FR-10 | „Nowy miesiąc": dialog z wyborem (A) odznacz wszystko, (B) odznacz stałe i usuń jednorazowe. Wymaga potwierdzenia + cofnięcie przez ~10 s                                                                                                                                                                                                               | M   |
| FR-11 | Eksport listy do pliku JSON i import (z walidacją schematu)                                                                                                                                                                                                                                                                                             | M   |
| FR-18 | Stabilne operacje zapisów: każda operacja kończy stan zapisywania po sukcesie lub błędzie, blokuje wielokrotne wywołanie i nie zamyka formularza przed potwierdzonym sukcesem | M |
| FR-12 | Autouzupełnianie nazw z historii dodanych produktów (z auto-przypisaniem ostatniej kategorii/jednostki); podpowiedź wskazuje istniejący produkt zamiast tworzyć duplikat                                                                                                                                                                                | N   |
| FR-13 | Działanie offline, instalacja jako PWA                                                                                                                                                                                                                                                                                                                  | M   |
| FR-14 | Logowanie przez Google; użytkownik niezalogowany korzysta z lokalnego `DexieRepository`, a zalogowany i uprawniony z `FirestoreRepository`                                                                                                                                                                                                               | S   |
| FR-15 | Wspólne „gospodarstwo": utworzenie, dołączenie przez kod zaproszenia (6–8 znaków), wyłącznie dla użytkowników z allowlisty i zweryfikowanego adresu e-mail                                                                                                                                                                                         | S   |
| FR-16 | Zmiany synchronizują się między urządzeniami w czasie rzeczywistym; offline kolejkuje zmiany, przy czym Dexie i Firestore nigdy nie zapisują jednocześnie                                                                                                                                                                                               | S   |
| FR-17 | Świadoma migracja istniejącej listy lokalnej do gospodarstwa po zgodzie użytkownika (scalanie duplikatów wg FR-1a); bez automatycznej migracji i bez kopiowania Firestore do Dexie po wylogowaniu                                                                                                                                                | S   |

## 6. Kryteria akceptacji (kluczowe)

- **FR-5:** Domyślny zestaw zawiera: Warzywa i owoce, Pieczywo, Nabiał, Mięso i ryby, Produkty suche, Konserwy i przetwory, Napoje, Chemia i higiena oraz Inne.
- **FR-1:** Pusta nazwa → komunikat i brak zapisu. Enter w polu nazwy dodaje produkt i zostawia fokus w polu (szybkie dodawanie wielu).
- **FR-1a:**
  - „Mleko" 1 l, potem dodanie „ mleko 2 L" → dialog: „Mleko już jest na liście (1 l). Dodać do istniejącego? Razem: 3 l". Po potwierdzeniu na liście jest jeden produkt: 3 l. Opcje: _Dodaj do istniejącego_ / _Dodaj osobno_ / _Anuluj_.
  - Normalizacja nazwy: trim, małe litery, zwinięte spacje, bez znaków diakrytycznych („Zażółć" = „zazolc", „Jajka" = „jajka ").
  - Ta sama jednostka → ilości się sumują. g↔kg i ml↔l są przeliczane do jednostki istniejącego produktu (500 g + 1 kg przy istniejącym kg = 1,5 kg). Jednostki niewspółmierne (np. szt i kg) nie sumują się: dialog oferuje tylko _Dodaj osobno_ / _Anuluj_.
  - Duplikat jest kupiony → dialog proponuje przywrócenie (checked=false) z nową ilością.
  - Produkt usunięty (soft delete) nie jest duplikatem.
  - Zmiana nazwy w edycji na istniejącą → ten sam dialog; po scaleniu edytowany produkt jest soft-deleted, a ilości sumują się.
- **FR-2:**
  - Po usunięciu aktywnego produktu pojawia się Toast przypięty do prawego górnego rogu ekranu, poza przewijaną listą. Widoczne są maksymalnie trzy powiadomienia, ułożone od najstarszego u góry do najnowszego na dole. Uwzględnia safe area, działa na telefonie i komputerze, nie zmienia układu listy i pozostaje nad pozostałymi elementami UI.
  - Toast zawiera tytuł „Produkt usunięty”, nazwę produktu, przycisk „Przywróć”, przycisk X i pasek odliczający domyślne ~5 s.
  - Każdy Toast ma własne odliczanie; czwarte i kolejne nowe powiadomienie usuwa z widoku najstarsze, ale nie przywraca usuniętego produktu. Toasty można zamykać i przywracać niezależnie.
  - X lub upływ czasu zamyka wybrany Toast, ale produkt pozostaje usunięty. Przywrócenie aktualizuje istniejący soft-deleted rekord, zachowuje jego ID i właściwości, po sukcesie zamyka tylko odpowiedni Toast i odświeża listę bez przeładowania.
  - Usunięcie najstarszego powiadomienia, zamknięcie, próba przywrócenia oraz odmontowanie czyści odpowiedni timer; stary timer nie może zamknąć innego Toastu. Wielokrotne kliknięcie „Przywróć” nie wykonuje wielokrotnej operacji.
  - Błąd przywracania jest jawnie pokazany przy odpowiednim powiadomieniu; produkt nie jest prezentowany jako przywrócony, a Toast pozostaje dostępny do ponowienia.
  - Cele dotykowe mają co najmniej 44 px, komunikat ma semantykę live region, nie blokuje listy, zachowuje czytelność na wąskim ekranie i respektuje `prefers-reduced-motion`.
- **FR-4:** Zmiana stanu widoczna < 100 ms, trwała po odświeżeniu strony.
- **FR-7:**
  - Domyślne sortowanie wg kategorii pokazuje sekcje kategorii w ich kolejności; produkty w każdej sekcji (także kupione) są sortowane po nazwie rosnąco, a kupione pozostają na dole swojej kategorii.
  - Sortowanie nazwą rosnąco/malejąco ukrywa nagłówki kategorii i sortuje wszystkie produkty globalnie po nazwie, niezależnie od kategorii.
  - Sortowanie czasem rosnąco/malejąco ukrywa nagłówki kategorii i sortuje wszystkie produkty globalnie po `createdAt` (rosnąco: od najstarszego; malejąco: od najnowszego).
  - Przy sortowaniu globalnym produkty kupione są na dole całej listy; wybrany kierunek nazwy lub czasu dotyczy kolejno produktów niekupionych i kupionych.
- **FR-9:** Pole „Stały produkt" jest dostępne przy tworzeniu i edycji. W formularzu tworzenia wybór pozostaje ustawiony dla kolejnych produktów dodawanych bez zamknięcia modala.
- **Wspólny formularz produktu:** Dodawanie i edycja używają tego samego komponentu z trybem `create` lub `edit`. Tryb tworzenia resetuje nazwę po sukcesie i zachowuje pozostałe wartości oraz ustawienie „Stały produkt” do następnego produktu; tryb edycji inicjalizuje wszystkie pola danymi wybranego produktu i przechodzi na dane kolejnego produktu bez stanu poprzedniej edycji.
- **Autouzupełnianie formularza produktu:** Formularz i wszystkie jego pola mają wyłączone podpowiedzi HTML przez `autoComplete="off"` oraz jednoznaczne nazwy `name`: `productName`, `productQuantity`, `productUnit`, `productCategory` i `productRecurring`. Pasek sugestii Android/przeglądarki może być nadal częściowo kontrolowany przez system lub przeglądarkę i nie można go zagwarantować jako całkowicie wyłączony z poziomu strony.
- **Zapis formularza:** Udane zapisanie edycji zamyka modal. Błąd zapisu pozostawia modal i wszystkie wpisane dane otwarte. Operacja zapisująca jest blokowana przed wielokrotnymi wywołaniami i resetuje stan zapisywania po sukcesie lub błędzie. Przycisk `Zapisz` znajduje się po lewej, a `Zamknij` po prawej stronie stałego dolnego wiersza.
- **Układ modala:** Pola formularza przewijają się niezależnie od dolnego wiersza przycisków. Rząd przycisków pozostaje widoczny przy klawiaturze ekranowej i dopasowaniu do `Visual Viewport`. Enter w polu nazwy zapisuje formularz, a przyciski nie mogą przypadkowo wywołać zamknięcia i zapisu jednocześnie.
- **FR-10:** Po wybraniu (B): produkty `recurring` mają `checked=false`, pozostałe są soft-deleted. Cofnięcie przywraca stan sprzed resetu.
- **FR-11:** Import niepoprawnego pliku nie modyfikuje danych i pokazuje błąd. Import pyta: zastąp / scal. W trybie scalania produkty o tej samej znormalizowanej nazwie są łączone wg FR-1a (bez dialogu).
- **FR-13:** Aplikację można zainstalować jako PWA na podstawie manifestu z ikonami 192×192, 512×512 i maskable. Favicon jest wizualnie zgodny z ikoną PWA: biały koszyk na niebieskim tle `#1d4ed8`, bez dodatkowej identyfikacji. Zestaw znajduje się w `public/`: `favicon.ico`, `favicon.svg`, `favicon-16x16.png`, `favicon-32x32.png` i `apple-touch-icon.png` (180×180). Grafika źródłowa to `public/pwa-192x192.png`. W `index.html` zasoby są podłączone przez `%BASE_URL%` i parametry wersji. Manifest nadal wskazuje osobne ikony instalacyjne 192×192, 512×512 i maskable. Pliki faviconów są wpisane do `includeAssets`, więc precache'uje je service worker. Nowa wersja jest pobierana wraz z aktualizacją precache i może wymagać ponownego odświeżenia oraz decyzji o aktualizacji PWA; cache faviconu jest kontrolowany przez przeglądarkę i nie należy go kasować globalnie. Po pierwszym załadowaniu aplikacja uruchamia się offline; aktualizacja service workera jest proponowana użytkownikowi. Lighthouse PWA bez błędów krytycznych.
- **FR-16:** Zmiana na urządzeniu A pojawia się na B w ≤ 3 s online; zmiany offline synchronizują się po odzyskaniu sieci.
- **FR-14:**
  - Nie zalogowany użytkownik zawsze działa na `DexieRepository`, bez wymagania połączenia z Firebase.
  - Zalogowany użytkownik przechodzi na `FirestoreRepository` dopiero po potwierdzeniu zarówno zweryfikowanego adresu e-mail, jak i dokładnego dopasowania do allowlisty.
  - Konto spoza allowlisty zostaje natychmiast wylogowane, pokazuje czytelny komunikat o braku dostępu i nie może uruchomić repozytorium Firestore ani zobaczyć danych gospodarstwa.
  - Wylogowanie natychmiast przywraca tryb Dexie i lokalną listę. Dane gospodarstwa nie są kopiowane do Dexie, a dane Firestore pozostają po wylogowaniu w chmurze i bezpiecznym cache przeglądarki.
- **FR-15 i zabezpieczenie Firebase:**
  - Dostęp do trybu współdzielonego jest ograniczony do dokładnie dwóch adresów e-mail właściciela i jego żony. Adresy są skonfigurowane w jednym centralnym miejscu w aplikacji, z pustymi miejscami do uzupełnienia podczas konfiguracji, bez fikcyjnych adresów.
  - Dozwolone jest tylko dokładne dopasowanie adresu e-mail; domena sama w sobie nie nadaje uprawnień. Pole `email_verified` musi być prawdą.
  - Uprawniony użytkownik może być członkiem gospodarstwa tylko po potwierdzonym członkostwie w jego modelu danych.
  - Zapisy w Firestore są dozwolone tylko dla uwierzytelnionego, zweryfikowanego użytkownika z e-mailem z allowlisty i odpowiednim członkostwem w gospodarstwie. Domyślnie odmówione są przypadki, których uprawnień nie da się jednoznacznie potwierdzić.
- **FR-16 i przełączanie repozytoriów:**
  - Nie ma osobnego przełącznika trybu lokalnego i współdzielonego; wybór wynika wyłącznie ze stanu uwierzytelnienia i uprawnień.
  - Przełączenie musi być atomowe z perspektywy UI: oczekujące operacje, błędy zapisu i brak internetu nie mogą skutkować utratą danych ani ukryciem niezsynchronizowanych zmian bez ostrzeżenia.
  - Firestore zachowuje mechanizmy offline i kolejkuje zmiany; Dexie zachowuje tryb lokalny offline. Cache i dane jednego gospodarstwa nie mogą być prezentowane po zalogowaniu się innego użytkownika lub innego gospodarstwa.
- **FR-17:**
  - Po zalogowaniu i potwierdzeniu uprawnień użytkownik może świadomie wybrać przeniesienie lokalnej listy Dexie do gospodarstwa.
  - Migracja nie jest wykonywana automatycznie. Przed wykonaniem aplikacja pokazuje zakres danych i potwierdzenie.
  - Migracja zachowuje soft delete, scalanie po `id` i znormalizowanej nazwie oraz sumowanie zgodne z FR-1a. Błędna lub niepotwierdzona operacja nie usuwa danych źródłowych.

## 7. Model danych

```ts
type Unit = 'szt' | 'kg' | 'g' | 'l' | 'ml' | 'opak'

interface Item {
  id: string // uuid
  name: string
  qty: number // > 0
  unit: Unit
  categoryId: string
  checked: boolean
  recurring: boolean
  createdAt: number // ms
  updatedAt: number // ms
  deletedAt: number | null // soft delete
}

interface Category {
  id: string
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

Domyślne kategorie: Warzywa i owoce, Pieczywo, Nabiał, Mięso i ryby, Produkty suche, Konserwy i przetwory, Napoje, Chemia i higiena, Inne (kategorii „Inne" nie można usunąć; usunięcie innej przenosi jej produkty do „Inne").

### Unikalność nazwy (FR-1a)

Nazwa jest kluczem logicznym produktu: `normalizeName(name)` = trim → małe litery → zwinięte spacje → usunięte znaki diakrytyczne. Wartość nie jest zapisywana, tylko liczona. Unikalność dotyczy produktów z `deletedAt = null` i obowiązuje tylko w aplikacji (nie w bazie), więc przy synchronizacji dwóch urządzeń duplikat może powstać chwilowo, a scalenie następuje przy najbliższym dodaniu lub edycji.
Przeliczanie jednostek: tylko g↔kg (×1000) i ml↔l (×1000). Pozostałe pary jednostek nie są przeliczane.

## 8. UX

- **Ekran główny:** pasek wyszukiwania, filtr, menu sortowania (kategorie domyślnie, nazwa rosnąco/malejąco, czas dodania rosnąco/malejąco); widok pogrupowany wg kategorii dla sortowania kategoriami oraz płaska lista bez nagłówków kategorii dla sortowania nazwą lub czasem dodania. W grupach kategorii produkty są zawsze sortowane po nazwie rosnąco. Pływający przycisk FAB „+” w prawym dolnym rogu otwiera modal dodawania produktu.
- **Cofanie usunięcia:** do trzech stałych Toastów w prawym górnym rogu, niezależnych od przewijania listy; najstarszy jest na górze, najnowszy na dole. Każdy zawiera nazwę usuniętego produktu, „Przywróć” i X; znika po ~5 s z paskiem postępu. Kolejne usunięcie ponad limit usuwa z widoku najstarszy Toast, ale pozostawia produkt usunięty. X i timeout nie przywracają produktu; wyłącznie „Przywróć” przywraca produkt wskazany przez dany Toast.
- **Menu (⋮):** Nowy miesiąc, Kategorie, Eksport/Import, (później) Konto i udostępnianie.
- Mobile-first (szerokość 360–430 px), obsługa jedną ręką, min. cele dotykowe 44 px, jasny i ciemny motyw wg systemu.
- Język interfejsu: polski.

### Wymagania UI mobile-first

- Wszystkie widoki muszą działać bez poziomego przewijania od 320 px.
- Nazwa produktu ma mieć pierwszeństwo w przestrzeni wiersza, może się zawijać i nie może nachodzić na ilość ani przyciski.
- Wiersz produktu musi zachowywać min. 44 px wysokości aktywnego obszaru oraz mieć elastyczny układ na wąskich ekranach.
- Ilość, jednostka i przyciski +/- pozostają czytelne; edycja i usunięcie są dyskretne, ale zachowują cele dotykowe 44 px.
- Nagłówki kategorii są kompaktowe, wyraźnie odróżnione od produktów i pokazują dyskretnie liczbę kupionych/wszystkich.
- Przy liście pogrupowanej dostępny jest przycisk „Zwiń wszystkie” / „Rozwiń wszystkie”; działanie obejmuje wszystkie widoczne kategorie i nie usuwa niezależnego stanu pojedynczych sekcji.
- Dodatkowe pola formularza dodawania są zawsze widoczne. Mechanizm rozwijania sekcji nie jest wymagany.
- Modal tworzenia i edycji dostosowuje wysokość do rzeczywistego widoku i klawiatury ekranowej (Visual Viewport); pola przewijają się pionowo niezależnie od stałego dolnego wiersza z przyciskami `Zapisz` i `Zamknij`.
- Udane zapisanie edycji zamyka modal; błąd pozostawia modal i dane formularza otwarte. Stan zapisu jest zawsze resetowany po sukcesie lub błędzie.
- Wyszukiwanie, filtry i sortowanie muszą być łatwe do użycia przy 320 px i przy wykorzystaniu większego ekranu.
- Formularz dodawania jest dostępny wyłącznie w modalu otwieranym przyciskiem FAB. Nie może być stale widoczny w głównym widoku.
- FAB ma ikonę „+”, stałe pozycjonowanie w prawym dolnym rogu, dostępny obszar dotykowy, `aria-label="Dodaj produkt"`, widoczny focus oraz stany hover i active.
- Modal ma nagłówek „Dodaj produkt”, przycisk X i responsywne pola nazwy, ilości, jednostki i kategorii. Treść może przewijać się pionowo.
- Formularz tworzenia zawiera „Stały produkt"; wybór pozostaje ustawiony dla kolejnych produktów dodawanych bez zamknięcia modala.
- Opcja „Stały produkt” jest widoczna w rozwiniętej sekcji „Szczegóły produktu”; sekcja zachowuje przewijanie i nie może być ukryta przez klawiaturę.
- Na telefonie modal tworzenia produktu jest pozycjonowany u góry, z wysokością dopasowaną do viewportu i przewijaniem zawartości.
- Modal dodawania zamyka się przyciskiem X lub przyciskiem `Zamknij`. Kliknięcie backdropu i naciśnięcie Escape nie zamykają tworzenia; zapis produktu nie zamyka modala.
- Po zapisaniu produktu modal pozostaje otwarty, pole nazwy jest czyszczone i ponownie aktywowane, a pozostałe pola zachowują bieżące wartości. Formularz pozwala szybko dodawać kolejne produkty.
- Arkusze i dialogi mają ograniczać wysokość do wysokości viewportu, przewijać treść pionowo i mieścić się na ekranie bez poziomego przewijania.
- Jasny i ciemny motyw zachowują tę samą hierarchię informacji. Akcenty są oszczędne; stany hover, active, focus i disabled muszą być widoczne.
- Długi tekst kategorii i nazwy produktu musi być obsługiwany przez zawijanie lub elastyczne skrócenie bez utraty dostępnych działań.

## 9. Wymagania niefunkcjonalne

- Pierwsze wyświetlenie < 2 s na średnim telefonie; bundle < 250 kB gzip.
- Dane wyłącznie na urządzeniu (MVP) lub w prywatnym gospodarstwie (sync); brak analityki i trackerów.
- Strict TS, testy jednostkowe logiki (sortowanie, grupowanie, reset, walidacja importu).
- Stabilność zapisów: operacje produktów, kategorii, resetu i importu muszą obsługiwać sukces, błąd i wielokrotne wywołanie bez pozostawiania stanu `saving`.
- Lista musi obsługiwać co najmniej 500 produktów bez sztucznego limitu i bez utraty możliwości dodawania, edycji, sortowania i zwijania kategorii.
- UI musi zachowywać poprawny stan przy równoczesnych instancjach korzystających z tej samej bazy IndexedDB.

## 10. Projekt synchronizacji (faza S)

- **Backend:** Firebase plan Spark (darmowy): Auth (Google) + Firestore.
- **Prywatność i allowlista:** Dane współdzielone są dostępne wyłącznie właścicielowi i jego żonie. Frontendowa allowlista i weryfikacja nie zastępują zabezpieczeń Firebase.
- **Struktura:**
  - `households/{hid}` → `{ name, memberUids: string[], inviteCode, createdAt }`
  - `households/{hid}/items/{id}` oraz `households/{hid}/categories/{id}` → dokumenty zgodne z modelem z pkt 7.
- **Konflikty:** osobny dokument na produkt → edycje różnych produktów się nie kolidują; ten sam produkt: last-write-wins wg `updatedAt` (czas serwera).
- **Offline:** włączona persystencja Firestore; `FirestoreRepository` implementuje ten sam `ListRepository`.
- **Wybór repozytorium:** `DexieRepository` dla stanu niezalogowanego i `FirestoreRepository` dopiero po zalogowaniu oraz pozytywnej weryfikacji allowlisty i `email_verified`. Zmiana repozytorium musi potwierdzić stan oczekujących operacji i brak utraty danych.
- **Logowanie i wylogowanie:** Po zalogowaniu odbywa się dokładna weryfikacja adresu i uprawnień; użytkownik nieuprawniony jest wylogowywany i nie może wejść do danych gospodarstwa. Wylogowanie nie kopiuje Firestore do Dexie i nie usuwa danych gospodarstwa.
- **Migracja:** Użytkownik musi potwierdzić migrację lokalnej listy Dexie do gospodarstwa. Operacja może być jedynie merge'em po `id` i znormalizowanej nazwie; bez zgody dane lokalne nie są przenoszone.
- **Cache i rozdzielenie danych:** Po wylogowaniu i kolejnym logowaniu cache Firestore musi być tak zarządzany, aby dane nie były widoczne użytkownikowi albo gospodarstwu, do którego nie należą. Nie dopuszcza się jednoczesnego zapisu do obu repozytoriów.
- **Reguły bezpieczeństwa:** Domyślnie deny. Dozwolony jest tylko uwierzytelniony użytkownik ze zweryfikowanym e-mailem, dokładnie dopasowanym do allowlisty dwóch adresów i potwierdzonym członkostwem w gospodarstwie. Członek ma dostęp wyłącznie do własnego dokumentu gospodarstwa i jego elementów. Sprawdzenia są wykonywane w `firestore.rules`, niezależnie od React. Dołączenie przez kod musi być ograniczone i nie może nadać członkostwa bez jasnego potwierdzenia uprawnienia.
- **Testy bezpieczeństwa:** Firebase Emulator Suite musi obejmować dozwolone konto, konto spoza allowlisty, konto z niezweryfikowanym e-mailem, próbę odczytu i zapis do obcego gospodarstwa oraz operacje bez uwierzytelnienia.
- **Dodatkowe blokowanie kont:** Firebase Blocking Functions `beforeUserCreated` i `beforeUserSignedIn` wymagają Firebase Authentication with Identity Platform i mogą sprawdzić allowlistę przed utworzeniem konta lub przed logowaniem. Stanowią jednak dodatkową warstwę, nie zastępują Security Rules. W małej aplikacji nie wdraża się ich automatycznie bez oceny kosztów Identity Platform i wymagań środowiska.

## 11. Ryzyka

- Reguły Firestore zbyt luźne → przegląd i test w emulatorze przed wdrożeniem.
- iOS Safari ogranicza PWA (m.in. czyszczenie danych po dłuższej nieaktywności) → eksport JSON jako backup; przypomnienie o backupie.
- Zakres rośnie → trzymać się non-goals i priorytetów.

## 12. Definition of Done (zadanie)

Kryteria akceptacji spełnione, testy przechodzą, lint i typecheck bez błędów, działa na realnym telefonie, `docs/tasks.md` zaktualizowany.
