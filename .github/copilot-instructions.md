# GitHub Copilot — Lista zakupów

Pracuj zgodnie z nadrzędnymi zasadami w `AGENTS.md`.

## Dokumentacja projektu

Źródła prawdy:
- `docs/spec.md` — wymagania produktu i kryteria akceptacji;
- `docs/plan.md` — decyzje techniczne i plan;
- `docs/architecture.md` — granice i przepływ architektury;
- `docs/tasks.md` — zakres i status zadań;
- `skill.md` lub `.github/skills/lista-zakupow-development/SKILL.md` — szczegółowy sposób pracy.

Przed zadaniem przeczytaj tylko właściwe sekcje i bezpośrednio powiązane pliki. Nie analizuj całego repozytorium bez potrzeby. Kod i testy są źródłem informacji o faktycznym stanie implementacji; dokumentacja docelowa nie oznacza, że funkcja już istnieje.

## Najważniejsze ograniczenia

- Rozwijaj istniejące rozwiązania; nie twórz równoległych mechanizmów.
- Zachowuj PWA, mobile-first, offline i Dexie.
- Nie zmieniaj modelu danych ani kontraktów bez sprawdzenia wpływu i aktualizacji SDD.
- Nie implementuj przyszłych zadań ani funkcji poza zakresem użytkownika.
- Nie używaj `VITE_FIREBASE_ALLOWED_EMAIL_1` ani `VITE_FIREBASE_ALLOWED_EMAIL_2`. Źródłem allowlisty jest `config/access.allowedEmails`, egzekwowane przez Firestore Security Rules.
- FirestoreRepository, pełne przełączanie trybów, bezpieczna obsługa cache i migracja Dexie → Firestore są zadaniami o określonym statusie w `docs/tasks.md`; nie zakładaj, że są już ukończone.
- Przy zmianach przekrojowych lub ryzykownych najpierw przedstaw krótki plan i poczekaj na akceptację. Przy małych, jednoznacznych poprawkach działaj bez zbędnej zwłoki.
- Nie wykonuj deployu ani zmian w Firebase Console bez wyraźnej zgody.

## Testy i odpowiedź

Dodaj/zmień testy adekwatne do zadania. Uruchamiaj tylko właściwe kontrole oraz szerszy zestaw, gdy zakres tego wymaga. Nie deklaruj testów, których nie uruchomiono. Raport końcowy ogranicz do zmian, plików, rzeczywistych wyników testów i aktualizacji SDD.
