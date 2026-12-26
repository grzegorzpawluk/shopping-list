import type { FirebaseOptions } from 'firebase/app'

const firebaseEnvironment = {
  VITE_FIREBASE_API_KEY: import.meta.env.VITE_FIREBASE_API_KEY,
  VITE_FIREBASE_AUTH_DOMAIN: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  VITE_FIREBASE_PROJECT_ID: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  VITE_FIREBASE_STORAGE_BUCKET: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  VITE_FIREBASE_MESSAGING_SENDER_ID: import.meta.env
    .VITE_FIREBASE_MESSAGING_SENDER_ID,
  VITE_FIREBASE_APP_ID: import.meta.env.VITE_FIREBASE_APP_ID,
}

type CompleteFirebaseEnvironment = {
  [Key in keyof typeof firebaseEnvironment]: string
}

function assertFirebaseEnvironment(
  environment: typeof firebaseEnvironment,
): asserts environment is CompleteFirebaseEnvironment {
  const missingVariables = Object.entries(environment)
    .filter(([, value]) => !value?.trim())
    .map(([name]) => name)

  if (missingVariables.length > 0) {
    throw new Error(
      `Missing required Firebase environment variables: ${missingVariables.join(', ')}. Add them to .env.local.`,
    )
  }
}

export function isFirebaseConfigured(): boolean {
  return Object.values(firebaseEnvironment).every((value) =>
    Boolean(value?.trim()),
  )
}

export function getFirebaseConfig(): FirebaseOptions {
  assertFirebaseEnvironment(firebaseEnvironment)

  return {
    apiKey: firebaseEnvironment.VITE_FIREBASE_API_KEY,
    authDomain: firebaseEnvironment.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: firebaseEnvironment.VITE_FIREBASE_PROJECT_ID,
    storageBucket: firebaseEnvironment.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: firebaseEnvironment.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: firebaseEnvironment.VITE_FIREBASE_APP_ID,
  }
}
