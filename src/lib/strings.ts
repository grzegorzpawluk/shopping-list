import type { Unit } from '../data/types'

export const strings = {
  addItem: 'Dodaj',
  addingItem: 'Dodawanie…',
  addItemOptions: 'Szczegóły produktu',
  addItemForm: 'Dodawanie produktu',
  addItemPlaceholder: 'Dodaj produkt…',
  appTitle: 'Lista zakupów',
  category: 'Kategoria',
  categoriesUnavailable: 'Nie udało się wczytać kategorii.',
  close: 'Zamknij',
  itemName: 'Nazwa produktu',
  itemNameRequired: 'Podaj nazwę produktu.',
  itemSaveFailed: 'Nie udało się dodać produktu.',
  otherCategory: 'Inne',
  quantity: 'Ilość',
  quantityInvalid: 'Ilość musi być większa od zera.',
  unit: 'Jednostka',
  undo: 'Cofnij',
} as const

export const unitOptions: ReadonlyArray<{ value: Unit; label: string }> = [
  { value: 'szt', label: 'szt' },
  { value: 'kg', label: 'kg' },
  { value: 'g', label: 'g' },
  { value: 'l', label: 'l' },
  { value: 'ml', label: 'ml' },
  { value: 'opak', label: 'opak' },
]
