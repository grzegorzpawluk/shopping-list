# Instrukcje dla GitHub Copilot — aplikacja „Lista zakupów"

Umieść ten plik w repozytorium jako `.github/copilot-instructions.md`.

## Kontekst projektu
Mobile-first PWA do list zakupów (dla 2 osób). Źródłem prawdy są dokumenty w `docs/`:
- `docs/spec.md` — co budujemy (wymagania FR-x, model danych, kryteria akceptacji)
- `docs/plan.md` — jak budujemy (architektura, decyzje, fazy)
- `docs/tasks.md` — lista zadań T-xx

**Zasada nr 1:** przed pisaniem kodu przeczytaj `docs/spec.md` i odpowiednie zadanie w `docs/tasks.md`. Jeśli kod miałby odbiegać od specyfikacji — zatrzymaj się i zapytaj, zamiast zgadywać. Nie dodawaj funkcji spoza zadania.

## Stack
- Vite + React 18+ + TypeScript (`strict: true`), bez `any`
- Tailwind CSS do stylów, podejście mobile-first
- Dexie (IndexedDB) + `dexie-react-hooks` (`useLiveQuery`) do danych lokalnych
- Vitest + React Testing Library do testów
- ESLint + Prettier; `vite-plugin-pwa` do PWA
- Później (faza sync): Firebase Auth (Google) + Firestore

## Architektura (obowiązkowe)
- Cała warstwa danych jest ukryta za interfejsem `ListRepository` (`src/data/repository.ts`). Komponenty **nigdy** nie importują Dexie ani Firebase bezpośrednio — tylko przez hooki z `src/features/*/hooks`.
- Implementacje: `DexieRepository` (MVP), później `FirestoreRepository`. Podmiana ma nie wymagać zmian w UI.
- Struktura katalogów: `src/features/{items,categories,reset,sync}`, `src/data`, `src/components` (wspólne UI), `src/lib` (utils).
- Logika czysta (sortowanie, grupowanie, reset) jako osobne funkcje w `src/lib` z testami jednostkowymi — bez zależności od Reacta.
- Usuwanie = soft delete (`deletedAt`), bo przyda się przy synchronizacji.

## Konwencje kodu
- Komponenty funkcyjne, nazwy plików `PascalCase.tsx` dla komponentów, `camelCase.ts` dla reszty.
- Typy domenowe tylko w `src/data/types.ts`.
- Stan lokalny w `useState`; globalnego store'a nie dodawaj bez zgody (dane żyją w Dexie).
- ID generuj przez `crypto.randomUUID()`. Daty jako timestamp w ms (`number`).
- Teksty UI po polsku, kod i komentarze po angielsku. Teksty UI trzymaj w jednym miejscu (`src/lib/strings.ts`), bez i18n.
- Dostępność: elementy klikalne to `<button>`/`<label>`, min. 44×44 px, widoczny focus, `aria-label` dla ikon.
- Małe, skupione commity (Conventional Commits: `feat:`, `fix:`, `test:`, `chore:`).

## Sposób pracy (po jednym zadaniu naraz)
1. Przeczytaj zadanie T-xx i powiązane FR-x.
2. Zaproponuj krótki plan zmian (pliki, które dotkniesz) i poczekaj na akceptację.
3. Zaimplementuj minimalną zmianę spełniającą kryteria akceptacji.
4. Dodaj/zaktualizuj testy. Uruchom `npm run lint`, `npm run typecheck`, `npm test`.
5. Zaznacz zadanie w `docs/tasks.md` i podaj, jak ręcznie sprawdzić wynik.

## Czego nie robić
- Nie dodawaj bibliotek bez uzasadnienia (preferuj platformę i to, co już jest w stacku).
- Nie zmieniaj modelu danych bez aktualizacji `docs/spec.md`.
- Nie commituj sekretów; konfiguracja Firebase tylko przez `.env.local` (`VITE_*`), plik w `.gitignore`.
- Nie pisz kodu „na zapas" pod funkcje z późniejszych faz (poza interfejsem repozytorium).
