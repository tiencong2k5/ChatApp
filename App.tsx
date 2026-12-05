import { StatusBar, useColorScheme } from 'react-native';
import {
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { AuthProvider } from './src/Context/AuthContext';
import RootNavigator from './src/navigation/RootNavigator';
import { testFirebaseConnection } from './src/services/firebase/testFirebase';
import { useEffect } from 'react';

function App() {
  const isDarkMode = useColorScheme() === 'dark';

  useEffect(() => {
    let active = true;

    testFirebaseConnection()
      .then(connected => {
        if (active) {
          console.info(
            connected
              ? 'Firebase Realtime Database connected.'
              : 'Firebase Realtime Database connection timed out.',
          );
        }
      })
      .catch(error => {
        if (active) {
          console.error('Firebase Realtime Database connection check failed.', error);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

export default App;
