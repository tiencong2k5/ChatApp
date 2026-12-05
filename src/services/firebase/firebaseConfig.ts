import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  getReactNativePersistence,
  initializeAuth,
} from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: 'AIzaSyDdJOW5o_YbcAhixnSDRsCdwXONB088FtE',
  authDomain: 'chatrealtime-6f02d.firebaseapp.com',
  databaseURL:
    'https://chatrealtime-6f02d-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'chatrealtime-6f02d',
  storageBucket: 'chatrealtime-6f02d.firebasestorage.app',
  messagingSenderId: '520317900770',
  appId: '1:520317900770:web:1917e319660a2d37414bbb',
  measurementId: 'G-L20JZLSX6Z',
};

const existingApp = getApps().some(app => app.name === '[DEFAULT]');
const app = existingApp ? getApp() : initializeApp(firebaseConfig);

export const auth = existingApp
  ? getAuth(app)
  : initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
export const database = getDatabase(app);
