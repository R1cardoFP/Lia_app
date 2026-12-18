import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const AUTH_TOKEN_KEY = "authToken";

export function getAuthToken() {
  return Platform.OS === "web"
    ? AsyncStorage.getItem(AUTH_TOKEN_KEY)
    : SecureStore.getItemAsync(AUTH_TOKEN_KEY);
}

export function setAuthToken(token: string) {
  return Platform.OS === "web"
    ? AsyncStorage.setItem(AUTH_TOKEN_KEY, token)
    : SecureStore.setItemAsync(AUTH_TOKEN_KEY, token);
}

export function deleteAuthToken() {
  return Platform.OS === "web"
    ? AsyncStorage.removeItem(AUTH_TOKEN_KEY)
    : SecureStore.deleteItemAsync(AUTH_TOKEN_KEY);
}
