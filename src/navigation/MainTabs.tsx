import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { getFocusedRouteNameFromRoute } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import ChatScreen from "../features/ChatHome/ChatScreen";
import DirectoryScreen from "../features/Directory/DiretoryScreen";
import NotificationScreen from "../features/Notification/NotificationScreen";
import ProfileScreen from "../features/Setting/SettingScreen";
import Ionicons from "@react-native-vector-icons/ionicons";
import ChatDetailScreen from "../features/ChatDetail/ChatDetailScreen";
import type { ChatStackParamList, MainTabsParamList } from "./navigation.types";


type IconName = React.ComponentProps<typeof Ionicons>['name']
const Tab = createBottomTabNavigator<MainTabsParamList>()
const ChatStack = createNativeStackNavigator<ChatStackParamList>();

function ChatsStackNavigator() {
    return (
        <ChatStack.Navigator screenOptions={{ headerShown: false }}>
            <ChatStack.Screen name="ChatHome" component={ChatScreen} />
            <ChatStack.Screen name="ChatDetailScreen" component={ChatDetailScreen} />
        </ChatStack.Navigator>
    );
}

function MainTabs() {
    
    return ( 
        <Tab.Navigator 
            screenOptions={({route}) => ({
                headerShown : false,
                tabBarActiveTintColor : '#0084ff',
                tabBarInactiveTintColor : 'gray',
                tabBarIcon : ({focused, color, size}) => {
                    let iconName : IconName = 'chatbubble'
                    if(route.name == 'Chats' ) iconName = focused ? 'chatbubble' : 'chatbubble-outline'
                    else if (route.name == 'People') iconName = focused ? 'people' : 'people-outline'
                    else if (route.name == 'Notification') iconName = focused ? 'notifications' : 'notifications-outline'
                    else if(route.name == 'Setting') iconName = focused ? 'menu' : 'menu-outline'
                    return(
                        <Ionicons name= {iconName} size={size} color={color} />
                    )
                },
            })}
        >
            <Tab.Screen
                name="Chats"
                component={ChatsStackNavigator}
                options={({ route }) => ({
                    title: 'Đoạn chat',
                    tabBarStyle:
                        getFocusedRouteNameFromRoute(route) === 'ChatDetailScreen'
                            ? { display: 'none' }
                            : undefined,
                })}
            />
            <Tab.Screen name="People" component={DirectoryScreen} options={{title : 'Mọi người'}}/>
            <Tab.Screen name="Notification" component={NotificationScreen} options={{title : 'Thông báo'}}/>
            <Tab.Screen name="Setting" component={ProfileScreen}/>
        </Tab.Navigator>
     );
}

export default MainTabs;