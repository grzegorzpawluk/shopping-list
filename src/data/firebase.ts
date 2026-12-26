import { getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import type { Firestore } from 'firebase/firestore'
import { getFirebaseConfig } from './firebaseConfig'

export interface FirebaseServices {
  app: FirebaseApp
  auth: Auth
}

let firebaseServices: FirebaseServices | undefined
let firestoreInstance: Firestore | undefined

export function getFirebaseServices(): FirebaseServices {
  if (firebaseServices) {
    return firebaseServices
  }

  const app =
    getApps().find((existingApp) => existingApp.name === '[DEFAULT]') ??
    initializeApp(getFirebaseConfig())

  firebaseServices = {
    app,
    auth: getAuth(app),
  }

  return firebaseServices
}

export async function getFirebaseFirestore(): Promise<Firestore> {
  if (firestoreInstance) {
    return firestoreInstance
  }

  const { app } = getFirebaseServices()
  const { getFirestore } = await import('firebase/firestore')
  firestoreInstance = getFirestore(app)

  return firestoreInstance
}
