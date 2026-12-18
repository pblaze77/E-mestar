import { StatusBar } from 'expo-status-bar'
import { Pressable, Text } from 'react-native'
import { NavigationContainer, DefaultTheme } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from './src/auth'
import type { RootStackParamList } from './src/navigation'
import { colors, Loading } from './src/ui'
import LoginScreen from './src/screens/LoginScreen'
import ChatScreen from './src/screens/ChatScreen'
import MyOffersScreen from './src/screens/MyOffersScreen'
import ConversationsScreen from './src/screens/ConversationsScreen'
import { useConversations } from './src/conversations'
import { RealtimeProvider } from './src/realtime'
import { JobOffersScreen, MyJobsScreen, NewJobScreen } from './src/screens/ClientScreens'
import { BrowseJobsScreen, ContractorProfileScreen, ContractorsScreen, MyProfileScreen } from './src/screens/ContractorScreens'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } })
const Stack = createNativeStackNavigator<RootStackParamList>()
const Tabs = createBottomTabNavigator()

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: colors.bg, primary: colors.accent } }

function LogoutButton() {
  const { logout } = useAuth()
  return (
    <Pressable accessibilityRole="button" onPress={logout} style={{ paddingHorizontal: 16 }}>
      <Text style={{ color: colors.accent, fontWeight: '600' }}>Odjava</Text>
    </Pressable>
  )
}

const tabOptions = {
  headerRight: () => <LogoutButton />,
  tabBarActiveTintColor: colors.accent,
  tabBarInactiveTintColor: colors.muted,
  tabBarLabelStyle: { fontSize: 12, fontWeight: '600' as const },
  tabBarIconStyle: { display: 'none' as const },
}

/** Ikone u donjoj traci su isključene, pa se broj nepročitanih poruka prikazuje u nazivu kartice. */
function useMessagesOptions() {
  const unread = useConversations().data?.reduce((sum, c) => sum + c.unread, 0)
  return { title: 'Poruke', tabBarLabel: unread ? `Poruke (${unread})` : 'Poruke' }
}

function ClientTabs() {
  const messages = useMessagesOptions()
  return (
    <Tabs.Navigator screenOptions={tabOptions}>
      <Tabs.Screen name="MyJobs" component={MyJobsScreen} options={{ title: 'Moji zahtjevi' }} />
      <Tabs.Screen name="NewJob" component={NewJobScreen} options={{ title: 'Novi zahtjev' }} />
      <Tabs.Screen name="Messages" component={ConversationsScreen} options={messages} />
      <Tabs.Screen name="Contractors" component={ContractorsScreen} options={{ title: 'Majstori' }} />
    </Tabs.Navigator>
  )
}

function ContractorTabs() {
  const messages = useMessagesOptions()
  return (
    <Tabs.Navigator screenOptions={tabOptions}>
      <Tabs.Screen name="BrowseJobs" component={BrowseJobsScreen} options={{ title: 'Poslovi' }} />
      <Tabs.Screen name="MyOffers" component={MyOffersScreen} options={{ title: 'Moje ponude' }} />
      <Tabs.Screen name="Messages" component={ConversationsScreen} options={messages} />
      <Tabs.Screen name="MyProfile" component={MyProfileScreen} options={{ title: 'Moj profil' }} />
    </Tabs.Navigator>
  )
}

function Root() {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  const signedIn = user && user.role !== 'Admin'
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'Natrag', headerTintColor: colors.accent, headerTitleStyle: { color: colors.text } }}>
      {!signedIn ? (
        <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      ) : (
        <>
          <Stack.Screen name="Tabs" component={user.role === 'Contractor' ? ContractorTabs : ClientTabs} options={{ headerShown: false }} />
          <Stack.Screen name="JobOffers" component={JobOffersScreen} options={({ route }) => ({ title: route.params.title })} />
          <Stack.Screen name="ContractorProfile" component={ContractorProfileScreen} options={({ route }) => ({ title: route.params.name })} />
          <Stack.Screen name="Chat" component={ChatScreen} options={({ route }) => ({ title: route.params.name })} />
        </>
      )}
    </Stack.Navigator>
  )
}

export default function App() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RealtimeProvider>
            <NavigationContainer theme={theme}>
              <Root />
            </NavigationContainer>
          </RealtimeProvider>
        </AuthProvider>
      </QueryClientProvider>
      <StatusBar style="dark" />
    </SafeAreaProvider>
  )
}
