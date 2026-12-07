import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// Connect specifically to the provisioned Firestore database instance
const configuredDatabaseId = (
  firebaseConfig as { firestoreDatabaseId?: string }
).firestoreDatabaseId;
export const db = configuredDatabaseId
  ? getFirestore(app, configuredDatabaseId)
  : getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Least-privilege Gmail API scope requested incrementally only when the user connects Gmail
export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
export const gmailAuthProvider = new GoogleAuthProvider();
gmailAuthProvider.addScope(GMAIL_SEND_SCOPE);
gmailAuthProvider.setCustomParameters({ prompt: 'consent select_account' });

// Keep authenticated users signed in across refreshes and sessions
setPersistence(auth, browserLocalPersistence).catch((error: unknown) => {
  const code =
    error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      ? error.code
      : 'unknown';
  console.error(`SpendSense AI: Failed to configure auth persistence (${code}).`);
});

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error(
        'SpendSense AI: Firestore client appears offline. Please verify Firebase configuration.'
      );
    }
  }
}
