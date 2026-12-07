import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@campus-find/design-system';
import { AuthProvider } from '@/context/AuthContext';

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" backgroundColor={colors.bgPage} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bgPage },
          headerTintColor: colors.textPrimary,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bgPage },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ title: 'Sign In' }} />
        <Stack.Screen name="register" options={{ title: 'Create College Account' }} />
        <Stack.Screen name="verify-email" options={{ title: 'Verify College Email' }} />
        <Stack.Screen name="items/[id]" options={{ title: 'Item Details' }} />
        <Stack.Screen name="claims/[id]" options={{ title: 'Claim Details' }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="my-reports" options={{ title: 'My Reports' }} />
        <Stack.Screen name="misconduct" options={{ title: 'Report Misconduct' }} />
      </Stack>
    </AuthProvider>
  );
}
