export type Unit = 'szt' | 'kg' | 'g' | 'l' | 'ml' | 'opak'

export interface Item {
  id: string
  name: string
  qty: number
  unit: Unit
  categoryId: string
  checked: boolean
  recurring: boolean
  createdAt: number
  updatedAt: number
  deletedAt: number | null
  revision?: number
}

export interface Category {
  id: string
  name: string
  order: number
  updatedAt: number
  deletedAt: number | null
}

export interface ExportFile {
  version: 1
  exportedAt: number
  categories: Category[]
  items: Item[]
}
