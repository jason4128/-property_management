import { initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, inMemoryPersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

let authInstance;
try {
  authInstance = getAuth(app);
} catch (e) {
  authInstance = initializeAuth(app, { persistence: inMemoryPersistence });
}

export const auth = authInstance;
export const db = getFirestore(
  app,
  firebaseConfig.firestoreDatabaseId || 'ai-studio-a537b000-3c00-46c0-981c-7d34e6b7e53b'
);
