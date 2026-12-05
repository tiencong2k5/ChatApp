import { createNativeStackNavigator } from '@react-navigation/native-stack';
import LoginScreen from '../features/Auth/LoginScreen';
import RegisterScreen from '../features/Auth/RegisterScreen';
import type { AuthStackParamList } from './navigation.types';

const Stack = createNativeStackNavigator<AuthStackParamList>();

function AuthStack() {
    return (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
        </Stack.Navigator>
    );
}

export default AuthStack;
