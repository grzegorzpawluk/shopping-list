# Plan techniczny: Lista zakupów

Plik: `docs/plan.md` · Odpowiada na pytanie **JAK** budujemy (zgodnie z `docs/spec.md`).

## 1. Decyzje architektoniczne

| #   | Decyzja                                                                                                            | Uzasadnienie                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| D1  | PWA zamiast aplikacji natywnej                                                                                     | Najszybsza droga, jedna baza kodu, instalacja z przeglądarki                     |
| D2  | Vite + React + TS strict                                                                                           | Znany stack, szybki dev loop                                                     |
| D3  | Tailwind CSS                                                                                                       | Szybkie, spójne style mobile-first                                               |
| D4  | Dexie (IndexedDB) jako storage MVP                                                                                 | Offline, reaktywne zapytania (`useLiveQuery`), większe limity niż localStorage   |
| D5  | Interfejs `ListRepository`                                                                                         | Podmiana na Firestore bez zmian w UI                                             |
| D6  | Soft delete + `updatedAt` od początku                                                                              | Gotowość pod synchronizację                                                      |
| D7  | Firebase Spark do sync                                                                                             | Darmowy, realtime, offline, Google Auth                                          |
| D8  | Hosting: Cloudflare Pages (lub Netlify)                                                                            | Darmowy, deploy z GitHuba                                                        |
| D9  | Brak routera w MVP                                                                                                 | Jeden ekran + dialogi/arkusze; router dodać, jeśli zajdzie potrzeba              |
| D10 | Unikalność produktu po znormalizowanej nazwie, egzekwowana w warstwie aplikacji (nie w bazie), z sumowaniem ilości | Wymóg użytkownika (mleko 1 l + 2 l = 3 l); działa tak samo dla Dexie i Firestore |
| D11 | Automatyczny wybór repozytorium: Dexie dla użytkownika niezalogowanego, Firestore dopiero po zalogowaniu i pozytywnej weryfikacji uprawnień | Brak osobnego przełącznika trybu; oba repozytoria zachowują ten sam interfejs |
| D12 | Prywatna allowlista dwóch dokładnych adresów e-mail | Domeny i brak `email_verified` nie nadają dostępu; allowlista jest utrzymywana centralnie i niezależnie egzekwowana w Security Rules |
| D13 | Migracja Dexie do gospodarstwa tylko za świadomą zgodą użytkownika | Nie kopiuje się danych przy każdym logowaniu i nie zapisuje jednocześnie do Dexie i Firestore |
| D14 | Izolacja cache i przełączanie repozytoriów bez utraty oczekujących zmian | Weryfikacja online/offline i poprawne sprzątanie subskrypcji przed zmianą aktywnego repozytorium |

## 2. Struktura projektu

```
.github/copilot-instructions.md
docs/{spec,plan,tasks}.md
src/
  data/        types.ts, repository.ts (interfejs), dexieRepository.ts, db.ts, seed.ts
  features/
    items/       ItemList, ItemRow, ProductFormModal, CreateItemModal, hooks
    categories/  CategoryManager, hooks
    reset/       NewMonthDialog
    transfer/    export/import JSON
    sync/        (faza 2) auth, household, firestoreRepository
  components/  Button, Sheet, Dialog, Toast (undo), ...
  lib/         sort.ts, group.ts, reset.ts, schema.ts, strings.ts, normalize.ts, units.ts, duplicates.ts
  App.tsx, main.tsx
```

## 3. Interfejs repozytorium (szkic)

```ts
interface ListRepository {
  subscribeItems(cb: (items: Item[]) => void): () => void
  subscribeCategories(cb: (c: Category[]) => void): () => void
  upsertItem(item: Item): Promise<void>
  softDeleteItem(id: string): Promise<void>
  upsertCategory(c: Category): Promise<void>
  softDeleteCategory(id: string): Promise<void>
  bulkApply(changes: { items?: Item[]; categories?: Category[] }): Promise<void> // reset, import, undo
}
```

Hooki (`useItems`, `useCategories`, `useActions`) opakowują repozytorium; komponenty znają tylko hooki.
Domyślny zestaw kategorii jest seedowany przy tworzeniu bazy. Dodanie nowej kategorii domyślnej wymaga migracji wersji Dexie, która dopisuje brakującą kategorię do istniejącej bazy bez zmiany kolejności jej dotychczasowych kategorii.

## 4. Fazy

### Faza 0 — Przygotowanie (poza kodem)

Konta, narzędzia, repo, dokumenty `docs/` i instrukcje Copilota (patrz sekcja „Co przygotować").

### Faza 1 — MVP lokalne (1–2 weekendy)

Szkielet, model, lista, kategorie, sortowanie/filtry, reset miesiąca, eksport/import.
**Wynik:** w pełni działająca lokalna aplikacja w przeglądarce.

### Faza 2 — PWA i wdrożenie (kilka godzin)

`vite-plugin-pwa` generuje manifest i service worker precache'ujący zasoby aplikacji; manifest zawiera ikony 192×192, 512×512 i maskable. Rejestracja service workera używa trybu prompt, a dostępna aktualizacja jest potwierdzana przez użytkownika. Konfiguracja respektuje bazową ścieżkę `/`. Ikony instalacyjne pochodzą z `public/pwa-192x192.png`, `public/pwa-512x512.png` i `public/pwa-maskable-512x512.png` i nie są zastępowane. Favicony używają tej samej identyfikacji: `public/favicon.ico`, `public/favicon.svg`, `public/favicon-16x16.png`, `public/favicon-32x32.png` i `public/apple-touch-icon.png`; są podłączone w `index.html` przez `%BASE_URL%`. Wszystkie pliki faviconów są wpisane do `includeAssets`, dzięki czemu są uwzględnione w precache i aktualizowane z nową wersją service workera. Przeglądarka może jednak przechować favicon niezależnie, dlatego po wdrożeniu należy sprawdzić odświeżenie lub wykonać twarde odświeżenie. Deploy na Cloudflare Pages, instalacja na telefonie i test offline.
**Wynik:** używasz aplikacji w sklepie. **Tu warto zacząć realnie korzystać** i zebrać uwagi przed synchronizacją.

### Faza 3 — Dopieszczenie (opcjonalnie)

Autouzupełnianie (FR-12), ciemny motyw, animacje, drag & drop kategorii.

### Faza 4 — Synchronizacja (1–2 weekendy)

Projekt Firebase, Google Auth i allowlista dokładnych adresów e-mail, model gospodarstwa i zaproszeń, `FirestoreRepository`, reguły bezpieczeństwa + testy w emulatorze, migracja danych lokalnych za zgodą użytkownika, bezpieczne przełączanie repozytoriów i test z drugim urządzeniem.

**Docelowy przepływ:**

1. Start aplikacji: stan logowania określa aktywny repozytorium. Domyślnie i dla użytkownika niezalogowanego aktywny jest `DexieRepository`.
2. Po kliknięciu logowania Google aplikacja pobiera profil, sprawdza `email_verified` oraz dokładne dopasowanie adresu do centralnej allowlisty dwóch rzeczywistych adresów skonfigurowanych przez właściciela.
3. Dopiero po pozytywnej weryfikacji i potwierdzeniu członkostwa w gospodarstwie aktywowany jest `FirestoreRepository`. Konto spoza allowlisty jest wylogowywane i pokazuje komunikat o braku dostępu; UI nie uruchamia odczytu ani zapisu Firestore dla tego konta.
4. Przy zalogowaniu użytkownik może świadomie zdecydować o migracji lokalnej listy Dexie do gospodarstwa. Operacja jest merge'em po `id` i znormalizowanej nazwie wg FR-1a i musi potwierdzić sukces przed odłączeniem danych źródłowych.
5. Wylogowanie odłącza aktywne repozytorium i przywraca `DexieRepository` z listą lokalną. Dane Firestore nie są kopiowane do Dexie.
6. Przełączanie sprawdza oczekujące operacje i stan synchronizacji. Użytkownik otrzymuje ostrzeżenie, jeżeli przełączenie mogłoby ukryć lub zagrozić utratą niezsynchronizowanych zmian. Nie dopuszcza się równoczesnego zapisu do Dexie i Firestore.
7. Cache Firestore jest izolowany i weryfikowany wraz ze zmianą użytkownika lub gospodarstwa, aby po ponownym logowaniu nie zostały pokazane dane poprzedniego użytkownika lub gospodarstwa.

**Zabezpieczenia Firebase:**

- `firestore.rules` domyślnie odmawia dostępu. Reguły wymagają uwierzytelnienia, `email_verified`, dokładnego dopasowania do allowlisty oraz potwierdzonego członkostwa gospodarstwa.
- Użytkownik nieuprawniony nie może odczytać ani zapisać żadnego dokumentu gospodarstwa.
- Testy emulatorowe obejmują oba dozwolone konta, konto spoza allowlisty, niezweryfikowany e-mail, obce gospodarstwo oraz odczyt/zapis bez logowania.
- Dodatkowe funkcje blokujące `beforeUserCreated` i `beforeUserSignedIn` są opcjonalną warstwą Authentication; wymagają Identity Platform i mogą generować koszty. Nie zastępują Security Rules.

**Rekomendacja i ocena blokowania kont:**

Rekomendacja na start: wdrożyć Google Auth, frontendową allowlistę i obowiązkowe Security Rules Firestore jako minimalny, wystarczający poziom dla tej małej aplikacji. Nie włączać blokujących funkcji Identity Platform od razu, dopóki nie zostaną przeanalizowane koszty i potrzeba blokowania konta już na etapie logowania. Ewentualne `beforeUserCreated`/`beforeUserSignedIn` mogą poprawić UX i zmniejszyć liczbę nieuprawnionych kont, ale nie są konieczne, gdy Firestore i React konsekwentnie odrzucają nieuprawnione żądania.

**Wynik:** Ty i żona na jednej liście, bez logowania wymagającego Firebase dla trybu lokalnego i z serwerowym ograniczeniem dostępu.

### Faza 5 — Utrzymanie

Backup JSON, drobne poprawki, aktualizacja zależności raz na jakiś czas.

## 5. Strategia testów

- **Jednostkowe (Vitest):** `sort`, `group`, `reset`, walidacja importu, normalizacja nazw, wykrywanie duplikatów, sumowanie i przeliczanie jednostek. Testy sortowania obejmują kategorię z nazwami rosnąco, cztery kierunki globalnego sortowania po nazwie/czasie niezależnie od kategorii i pozycję kupionych produktów na końcu.
- **Komponentowe (RTL):** dodanie produktu, odznaczenie, dialog resetu z cofnięciem, pojedynczy Toast cofania usunięcia (zastępowanie, X, timeout, zachowanie danych oraz szybkie przywracanie).
- **Regresja UI:** globalne i pojedyncze zwijanie kategorii, zawsze widoczne pola dodawania, sukces/błąd edycji, wielokrotne dodawanie i edycja.
- **Obciążenie:** renderowanie i stabilność zapisów dla 100, 300 i 500 produktów.
- **Ręczne na telefonie:** checklista z `tasks.md` (offline, instalacja, klawiatura mobilna).
- **Faza sync:** Firebase Emulator Suite dla reguł i repozytorium.
- **Faza sync:** testy UI i repozytorium dla wyboru Dexie/Firestore, wylogowania i ponownego logowania, migracji za zgodą oraz oczekujących/odłączonych operacji.
- **Security Rules:** testy emulatorowe allowlisty, `email_verified`, członkostwa gospodarstwa i braku uwierzytelnienia; testy z obcym gospodarstwem i próbami obejścia.

## 6. System wizualny i responsywność

- Tailwind CSS pozostaje źródłem klas layoutu i stanu; wspólne wartości kontrolki, promienia i odstępów są zdefiniowane jako tokeny CSS w `src/index.css`.
- Widok bazuje na mobile-first: 320 px jest najmniejszą obsługiwaną szerokością, a kontrolki zachowują min. 44 px wysokości.
- Lista używa elastycznych i responsywnych układów, bez stałych szerokości wymuszających overflow. Nazwa produktu zajmuje główną kolumnę, a ilość oraz akcje przenoszą się na drugi poziom na małym ekranie.
- Formularz tworzenia i edycji jest realizowany przez jeden komponent `ProductFormModal` w trybie `create` lub `edit`. FAB w `CreateItemModal` otwiera formularz tworzenia i pozostaje nad przewijaną listą.
- Modal dodawania używa opcji `closeOnBackdrop=false` i `closeOnEscape=false`; może zostać zamknięty przyciskiem X albo `Zamknij`. Modal edycji zachowuje domyślne zamykanie backdropem i Escape.
- Po zapisie formularz usuwa tylko nazwę, zachowuje ilość, jednostkę i kategorię oraz ponownie skupia pole nazwy. Zapis jest blokowany podczas oczekującego `upsert/bulkApply`.
- Formularz tworzenia zachowuje stan `recurring` dla kolejnych produktów dodawanych bez zamknięcia modala.
- Opcja `recurring` pozostaje w sekcji „Szczegóły produktu” i jest dostępna po jej rozwinięciu; sekcja ma ograniczoną wysokość i przewijanie na małym ekranie.
- `Dialog` dodawania może używać pozycjonowania `top`; na telefonie panel jest przy górnej krawędzi, na większych ekranach pozostaje wyśrodkowany.
- `ModalSurface` dostosowuje maksymalną wysokość panelu do `visualViewport.height` i obsługuje zmianę wysokości oraz przewijanie zawartości przy klawiaturze ekranowej.
- Formularz edycji używa tego samego `ProductFormModal` z pozycjonowaniem `top`; inicjalizacja odtwarza dane aktualnego produktu, a zapis zamyka modal tylko po udanym promise repozytorium.
- Formularz tworzenia i edycji używa `type="search"` dla pól nazwy i ilości, z `enterKeyHint="done"` oraz `autoCapitalize="sentences"`; ilość zachowuje `inputMode="decimal"`. Te ustawienia ograniczają pasek autouzupełniania nad klawiaturą, ale system lub przeglądarka mogą go nadal wyświetlić.
- Dolny wiersz formularza ma przyciski `Zapisz` po lewej i `Zamknij` po prawej. Obszar pól przewija się niezależnie od tego wiersza, który pozostaje widoczny przy zmianie wysokości `Visual Viewport`.
- Operacje zapisujące mają ref-blokadę przed stanem React oraz `try/catch/finally`, aby uniknąć wielokrotnego wywołania i pozostawienia `saving`.
- Sortowanie realizuje czysta funkcja `sortItems`: domyślny tryb kategorii zachowuje kolejność kategorii i sortuje produkty wewnątrz każdej z nich po nazwie rosnąco. Tryby nazwy i czasu sortują jedną globalną listę produktów niezależnie od kategorii, rosnąco lub malejąco. Dla sortowania nazwy/czasu UI ukrywa nagłówki kategorii. Produkty kupione pozostają na końcu listy globalnej lub swojej grupy w trybie kategorii; wybrany kierunek obowiązuje osobno wśród kupionych i niekupionych.
- Widok listy musi dobierać prezentację do trybu sortowania: kategorie grupują tylko produkty w trybie kategorii, natomiast dla nazwy i czasu renderowane są pojedyncze, płaskie listy bez sekcji kategorii. Filtry i wyszukiwanie stosują się przed wyświetleniem wyników w każdym z widoków.
- Wspólne komponenty `Button`, `Dialog`, `Sheet`, `ModalSurface` i `Toast` stanowią podstawę spójnych kształtów, focusów i stanów.
- Toast cofania usunięcia korzysta ze wspólnego komponentu `Toast`, ale jest renderowany jako jeden stały overlay nad listą i modalami, z odstępem od safe area. Stan wskazuje dokładny usunięty rekord; nowe udane usunięcie zastępuje go, a jeden timer jest anulowany przy zamknięciu, przywracaniu, zastąpieniu i odmontowaniu. Subtelne animacje pojawienia/zniknięcia respektują `prefers-reduced-motion`; pasek postępu pozostaje czytelnym wskaźnikiem upływu czasu. Toasty cofania resetu i scalania zachowują dotychczasowe zachowanie.
- Arkusze i dialogi mają ograniczoną wysokość viewportu, obsługiwać przewijanie pionowe i safe area.
- Preferencje jasnego/ciemnego motywu są zachowane bez wprowadzania osobnych wariantów layoutu.

## 7. Reset i transfer danych

- Logika resetu miesięcznego znajduje się w czystej funkcji `src/lib/reset.ts`; tryb A odznacza aktywne produkty, tryb B odznacza stałe i soft-deletes jednorazowe.
- Dialog `NewMonthDialog` potwierdza wybór i używa `bulkApply` przez `useActions`. Cofnięcie przywraca pełny stan produktów sprzed resetu przez około 10 s.
- Eksport i import są prezentowane w dialogu `ImportExportDialog` dostępnym z menu. Eksport tworzy plik JSON zgodny z `ExportFile`.
- Walidacja importu odbywa się w `src/lib/schema.ts` bez zmiany modelu i bez nowej zależności zewnętrznej.
- Import zastępuje istniejące aktywne dane dopiero po wyborze „Zastąp”. Tryb „Scal” nie pokazuje dialogu duplikatów i używa normalizacji oraz `mergeQty` zgodnie z FR-1a.

## 8. Workflow z Copilotem

1. Tryb **Agent** w Copilot Chat; model wg uznania.
2. Dla każdego zadania prompt:
   > Zrealizuj zadanie T-0X z docs/tasks.md zgodnie z docs/spec.md i docs/plan.md. Najpierw przedstaw plan zmian i poczekaj na akceptację.
3. Przeglądaj diff, uruchom `npm run lint && npm run typecheck && npm test`, sprawdź w przeglądarce, commit.
4. Jeśli Copilot proponuje coś spoza specyfikacji — najpierw zaktualizuj spec, dopiero potem kod.
5. Zadania z oznaczeniem 🔍 przejrzyj szczególnie uważnie (logika resetu, import, reguły Firestore).
6. Opcjonalnie: zapisz powtarzalny prompt jako `.github/prompts/task.prompt.md`, by wywoływać go jedną komendą.

## 9. Wdrożenie

- Repo na GitHub → Cloudflare Pages (build: `npm run build`, output: `dist`).
- Zmienne środowiskowe Firebase (`VITE_FIREBASE_*`) dodane w panelu hostingu (faza 4).
- Każdy push do `main` = automatyczny deploy; gałąź robocza = podgląd.
