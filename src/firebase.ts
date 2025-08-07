// src/firebase.ts
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// 🔥 REPLACE THIS WITH YOUR FIREBASE CONFIG 🔥
// Get this from Firebase Console > Project Settings > General > Your apps > Web app
const firebaseConfig = {
  apiKey: "AIzaSyDULg4MjudyIVKoX-N8e8tgJIcNGeGswjQ",
  authDomain: "daybook-f6e1d.firebaseapp.com",
  databaseURL: "https://daybook-f6e1d-default-rtdb.firebaseio.com",
  projectId: "daybook-f6e1d",
  storageBucket: "daybook-f6e1d.firebasestorage.app",
  messagingSenderId: "734200385301",
  appId: "1:734200385301:web:94bbdd9700bce7ac1be31c",
  measurementId: "G-3QZKNHBDVX"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase Authentication and get a reference to the service
export const auth = getAuth(app);

// Initialize Cloud Firestore and get a reference to the service
export const db = getFirestore(app);

export default app;