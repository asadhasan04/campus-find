import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@campus-find/design-system';

export default function RootLayout() {
  return (
    <>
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
      </Stack>
    </>
  );
}
