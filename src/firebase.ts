import { initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  OAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";

const app = initializeApp(firebaseConfig);
if (typeof window !== "undefined") {
  try {
    initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    // Already initialized or server environment
  }
}
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const appleProvider = new OAuthProvider("apple.com");
appleProvider.addScope("email");
appleProvider.addScope("name");

export async function signInWithGoogleRedirect(): Promise<void> {
  await signInWithRedirect(auth, googleProvider);
}

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("the client is offline")
    ) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

if (typeof window !== "undefined") {
  void testConnection();
}

export async function signInWithGooglePopup(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signInWithApplePopup(): Promise<User> {
  const credential = await signInWithPopup(auth, appleProvider);
  return credential.user;
}

export async function signUpWithEmail(email: string, pass: string): Promise<User> {
  const credential = await createUserWithEmailAndPassword(auth, email, pass);
  return credential.user;
}

export async function signInWithEmail(email: string, pass: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email, pass);
  return credential.user;
}

export async function updateCurrentFirebasePassword(
  newPassword: string
): Promise<boolean> {
  const current = auth.currentUser;
  if (!current) return false;
  const hasPasswordProvider = current.providerData.some(
    (p) => p.providerId === "password"
  );
  if (!hasPasswordProvider) return false;
  await updatePassword(current, newPassword);
  return true;
}

export async function updateFirebaseUserProfile(updates: {
  displayName?: string;
  photoURL?: string | null;
}): Promise<void> {
  const current = auth.currentUser;
  if (!current) return;
  const payload: { displayName?: string; photoURL?: string } = {};
  if (typeof updates.displayName === "string") {
    payload.displayName = updates.displayName.trim().slice(0, 100);
  }
  // Only store short HTTPS URLs in Firebase Auth photoURL; uploaded data URLs stay in backend/local state
  if (
    typeof updates.photoURL === "string" &&
    updates.photoURL.length <= 500 &&
    (updates.photoURL === "" || /^https?:\/\//i.test(updates.photoURL))
  ) {
    payload.photoURL = updates.photoURL;
  }
  if (Object.keys(payload).length > 0) {
    await updateProfile(current, payload);
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}
