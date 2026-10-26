import { createContext, ReactNode, useContext } from "react";
import { useState } from "react";
import { User } from "../types/user.type";

interface AuthContextType {
    isAuthenticated  : boolean
    user : string | null
    userToken : string | null
    isLoading : boolean ;
    signIn : (email : string , password : string) => Promise<void>
    signOut : () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({children} : {children : ReactNode}) => {
    const [isLoading, setIsLoading] = useState(true);
    const [userToken, setUserToken] = useState(null)

    const signIn = async (email : string, password : string) => {
        
    }
    
    const signOut = async () => {

    }

    return(
        <AuthContext.Provider value={{isLoading, signIn, signOut, userToken }}>
            {children}
        </AuthContext.Provider>
    )
}

export const useAuth = () => {
    const context = useContext(AuthContext);
    if(!context){
        throw new Error(
            'useAuth must be used inside AuthProvider',
        );
    }
    return context;
}