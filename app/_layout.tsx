import { DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import 'react-native-reanimated';
 
import { AuthProvider } from '../contexts/authContext';
import { ReservaProvider } from '../contexts/reservaContext';
 
export const unstable_settings = { 
  anchor: 'login', 
}; 
 
export default function RootLayout() { 
  return ( 
    <AuthProvider>
      <ReservaProvider>
        <ThemeProvider value={DefaultTheme}> 
          <Stack> 
            <Stack.Screen name="login" options={{  
                headerShown: true,               
                headerTitle: '',                   
                headerStyle: { 
                  backgroundColor: '#065294',      
                }, 
                headerTintColor: '#fff',
                headerShadowVisible: false,        
                headerBackVisible: false,  
              }} /> 
            <Stack.Screen  
              name="register"  
              options={{  
                headerShown: true,               
                headerTitle: '',                   
                headerStyle: { 
                  backgroundColor: '#00a385',      
                }, 
                headerShadowVisible: false,        
                headerTintColor: '#fff',         
              }} 
            /> 
            <Stack.Screen name="(protected)" options={{ headerShown: false }} /> 
          </Stack> 
        </ThemeProvider> 
      </ReservaProvider>
    </AuthProvider>
  ); 
}