import { database } from './db'
import { DexieRepository } from './dexieRepository'
import type { ListRepository } from './repository'

export const listRepository: ListRepository = new DexieRepository(database)
