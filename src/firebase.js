import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getAnalytics, isSupported } from "firebase/analytics";

const firebaseConfig = {
  apiKey: "AIzaSyC7tYgb6RT0w1SrtqZ6Gur3RGbbY6A4Yxk",
  authDomain: "pnl-beddings.firebaseapp.com",
  projectId: "pnl-beddings",
  storageBucket: "pnl-beddings.firebasestorage.app",
  messagingSenderId: "736933583763",
  appId: "1:736933583763:web:4ecd356f885f0778e52666",
  measurementId: "G-5NCFC1B8CM",
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

// Analytics only works in a real browser (not during server-side build steps),
// so check support before initializing.
isSupported().then((supported) => {
  if (supported) getAnalytics(app);
});
