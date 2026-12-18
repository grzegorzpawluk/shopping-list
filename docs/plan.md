# Plan techniczny: Lista zakupów

Plik: `docs/plan.md` · Odpowiada na pytanie **JAK** budujemy (zgodnie z `docs/spec.md`).

## 1. Decyzje architektoniczne

| # | Decyzja | Uzasadnienie |
|---|---------|--------------|
| D1 | PWA zamiast aplikacji natywnej | Najszybsza droga, jedna baza kodu, instalacja z przeglądarki |
| D2 | Vite + React + TS strict | Znany stack, szybki dev loop |
| D3 | Tailwind CSS | Szybkie, spójne style mobile-first |
| D4 | Dexie (IndexedDB) jako storage MVP | Offline, reaktywne zapytania (`useLiveQuery`), większe limity niż localStorage |
| D5 | Interfejs `ListRepository` | Podmiana na Firestore bez zmian w UI |
| D6 | Soft delete + `updatedAt` od początku | Gotowość pod synchronizację |
| D7 | Firebase Spark do sync | Darmowy, realtime, offline, Google Auth |
| D8 | Hosting: Cloudflare Pages (lub Netlify) | Darmowy, deploy z GitHuba |
| D9 | Brak routera w MVP | Jeden ekran + dialogi/arkusze; router dodać, jeśli zajdzie potrzeba |

## 2. Struktura projektu

```
.github/copilot-instructions.md
docs/{spec,plan,tasks}.md
src/
  data/        types.ts, repository.ts (interfejs), dexieRepository.ts, db.ts, seed.ts
  features/
    items/       ItemList, ItemRow, AddItemBar, EditItemSheet, hooks
    categories/  CategoryManager, hooks
    reset/       NewMonthDialog
    transfer/    export/import JSON
    sync/        (faza 2) auth, household, firestoreRepository
  components/  Button, Sheet, Dialog, Toast (undo), ...
  lib/         sort.ts, group.ts, reset.ts, schema.ts, strings.ts
  App.tsx, main.tsx
```

## 3. Interfejs repozytorium (szkic)

```ts
type RepositoryErrorHandler = (error: unknown) => void;

interface ListRepository {
  initialize(): Promise<void>;
  getItems(): Promise<Item[]>;
  getCategories(): Promise<Category[]>;
  subscribeItems(
    cb: (items: Item[]) => void,
    onError: RepositoryErrorHandler
  ): () => void;
  subscribeCategories(
    cb: (c: Category[]) => void,
    onError: RepositoryErrorHandler
  ): () => void;
  upsertItem(item: Item): Promise<void>;
  softDeleteItem(id: string): Promise<void>;
  upsertCategory(c: Category): Promise<void>;
  softDeleteCategory(id: string): Promise<void>;
  bulkApply(changes: { items?: Item[]; categories?: Category[] }): Promise<void>; // reset, import, undo
}
```

Hooki (`useItems`, `useCategories`, `useActions`) opakowują repozytorium; odczyty
`getItems` i `getCategories` są zapytaniami `useLiveQuery`. Komponenty znają tylko
hooki, a błędy subskrypcji mają jawny handler.

## 4. Fazy

### Faza 0 — Przygotowanie (poza kodem)
Konta, narzędzia, repo, dokumenty `docs/` i instrukcje Copilota (patrz sekcja „Co przygotować").

### Faza 1 — MVP lokalne (1–2 weekendy)
Szkielet, model, lista, kategorie, sortowanie/filtry, reset miesiąca, eksport/import.
**Wynik:** w pełni działająca lokalna aplikacja w przeglądarce.

### Faza 2 — PWA i wdrożenie (kilka godzin)
Manifest, service worker, ikony, deploy na Cloudflare Pages, instalacja na telefonie, test offline.
**Wynik:** używasz aplikacji w sklepie. **Tu warto zacząć realnie korzystać** i zebrać uwagi przed synchronizacją.

### Faza 3 — Dopieszczenie (opcjonalnie)
Autouzupełnianie (FR-12), ciemny motyw, animacje, drag & drop kategorii.

### Faza 4 — Synchronizacja (1–2 weekendy)
Projekt Firebase, Auth Google, model gospodarstwa i zaproszeń, `FirestoreRepository`, reguły bezpieczeństwa + testy w emulatorze, migracja danych lokalnych, test z drugim urządzeniem.
**Wynik:** Ty i żona na jednej liście.

### Faza 5 — Utrzymanie
Backup JSON, drobne poprawki, aktualizacja zależności raz na jakiś czas.

## 5. Strategia testów
- **Jednostkowe (Vitest):** `sort`, `group`, `reset`, walidacja importu, normalizacja nazw.
- **Komponentowe (RTL):** dodanie produktu, odznaczenie, dialog resetu z cofnięciem.
- **Ręczne na telefonie:** checklista z `tasks.md` (offline, instalacja, klawiatura mobilna).
- **Faza sync:** Firebase Emulator Suite dla reguł i repozytorium.

## 6. Workflow z Copilotem
1. Tryb **Agent** w Copilot Chat; model wg uznania.
2. Dla każdego zadania prompt:
   > Zrealizuj zadanie T-0X z docs/tasks.md zgodnie z docs/spec.md i docs/plan.md. Najpierw przedstaw plan zmian i poczekaj na akceptację.
3. Przeglądaj diff, uruchom `npm run lint && npm run typecheck && npm test`, sprawdź w przeglądarce, commit.
4. Jeśli Copilot proponuje coś spoza specyfikacji — najpierw zaktualizuj spec, dopiero potem kod.
5. Zadania z oznaczeniem 🔍 przejrzyj szczególnie uważnie (logika resetu, import, reguły Firestore).
6. Opcjonalnie: zapisz powtarzalny prompt jako `.github/prompts/task.prompt.md`, by wywoływać go jedną komendą.

## 7. Wdrożenie
- Repo na GitHub → Cloudflare Pages (build: `npm run build`, output: `dist`).
- Zmienne środowiskowe Firebase (`VITE_FIREBASE_*`) dodane w panelu hostingu (faza 4).
- Każdy push do `main` = automatyczny deploy; gałąź robocza = podgląd.
