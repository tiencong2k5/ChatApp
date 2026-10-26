import { StatusBar, View, Text, StyleSheet, TextInput, FlatList, TouchableOpacity, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Search } from "lucide-react-native";
import { ChatList } from "../../api/ChatList";
import  { ChatListItem } from "../../api/ChatList";

function ChatScreen() {
    
    // Render 1 item cuộc trò chuyện trong danh sách chính
    const renderConversationItem = ({ item }: { item: ChatListItem }) => {
        const hasUnread = item.unreadCount > 0;
        return(
            <TouchableOpacity
                style = {styles.conversationItem}
            >   
                {/* Avatar + Online Indicator */}
                <View style={styles.avatarContainer}>
                    <Image source={item.avatarUrl ? { uri: item.avatarUrl } : undefined} style={styles.avatar}/>
                </View>
                {/* Thông tin tin nhắn chính */}
                <View style={styles.chatInfo}>
                    <Text style={[styles.userName, hasUnread && styles.unreadText]} numberOfLines={1}>
                        {item.name}
                    </Text>
                    <Text style = {styles.lastMessage}>
                        {item.lastMessage?.content}
                    </Text>
                </View>
            </TouchableOpacity>
        )
    }


    return ( 
        <SafeAreaView style ={styles.container}>
            <StatusBar barStyle="dark-content"  />
            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Đoạn chat</Text>
            </View>

            {/* Ô tìm kiếm */}
            <View style = {styles.searchContainer}>
                <Search size={20} color="#64748B" />
                <TextInput
                    style ={styles.searchInput}
                    placeholder="Tìm kiếm ..."
                    placeholderTextColor="#94A3B8"
                    
                />
            </View>
            {/* Danh sách cuộc trò chuyện */}
            <FlatList
                data ={ChatList}
                keyExtractor={(item) => item.id}
                renderItem={renderConversationItem}
            />

            
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#F8FAFC",
    },
    header: {
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: 16,
    },
    headerTitle: {
        color: "#0F172A",
        fontSize: 28,
        fontWeight: "700",
    },
    searchContainer: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        marginHorizontal: 16,
        marginBottom: 12,
        paddingHorizontal: 14,
        height: 48,
        borderRadius: 12,
        backgroundColor: "#E2E8F0",
    },
    searchInput: {
        flex: 1,
        paddingVertical: 0,
        color: "#0F172A",
        fontSize: 15,
    },

    /* Conversation Item */
    conversationItem: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    avatarContainer: {
        width: 52,
        height: 52,
        marginRight: 12,
        borderRadius: 26,
        backgroundColor: "#CBD5E1",
        overflow: "hidden",
    },
    avatar: {
        width: "100%",
        height: "100%",
    },
    chatInfo: {
        flex: 1,
        justifyContent: "center",
        minHeight: 52,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: "#E2E8F0",
    },
    unreadText: {
        fontWeight: "700",
    },
    userName: {
        marginBottom: 4,
        color: "#0F172A",
        fontSize: 16,
        fontWeight: "600",
    },
    lastMessage: {
        color: "#64748B",
        fontSize: 14,
    },
})

export default ChatScreen;