import { StatusBar } from 'expo-status-bar'
import { Platform, Pressable, Text, View } from 'react-native'
import { NavigationContainer, DefaultTheme } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { createBottomTabNavigator, type BottomTabNavigationOptions } from '@react-navigation/bottom-tabs'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from './src/auth'
import { restoreLists } from './src/cache'
import { navigationRef, useRootNavigation, type RootStackParamList } from './src/navigation'
import { Avatar, colors, EmptyScreen, Loading } from './src/ui'
import { Icon, type IconName } from './src/icons'
import AccountScreen from './src/screens/AccountScreen'
import CityScreen from './src/screens/CityScreen'
import JobScreen from './src/screens/JobScreen'
import LoginScreen from './src/screens/LoginScreen'
import RegisterScreen from './src/screens/RegisterScreen'
import EditProfileScreen, { sectionTitle } from './src/screens/EditProfileScreen'
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen'
import { AdminReviewsScreen, AdminStatisticsScreen, AdminVerificationsScreen, usePendingCount } from './src/screens/AdminScreens'
import ChatScreen from './src/screens/ChatScreen'
import MyOffersScreen from './src/screens/MyOffersScreen'
import VisitsScreen from './src/screens/VisitsScreen'
import ConversationsScreen from './src/screens/ConversationsScreen'
import VerificationScreen from './src/screens/VerificationScreen'
import { useUnreadCount } from './src/conversations'
import { RealtimeProvider } from './src/realtime'
import ConfirmEmailScreen, { DirectJobScreen, NewJobTab } from './src/screens/ConfirmEmailScreen'
import { JobOffersScreen, MyJobsScreen } from './src/screens/ClientScreens'
import { BrowseJobsScreen, ContractorProfileScreen, ContractorsScreen, MyProfileScreen } from './src/screens/ContractorScreens'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } })
const lastUser = restoreLists(queryClient)
const Stack = createNativeStackNavigator<RootStackParamList>()
const Tabs = createBottomTabNavigator()

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: colors.bg, primary: colors.accent } }

/** inset: razmak od ruba; iPhone ga u zaglavlju zaslona sa strelicom dodaje sam. */
function SettingsButton({ inset = 16 }: { inset?: number }) {
  const nav = useRootNavigation()
  return (
    <Pressable accessibilityRole="button" hitSlop={8} onPress={() => nav.navigate('Account')} style={{ paddingHorizontal: inset }}>
      <Text style={{ fontSize: 16, color: colors.accent, fontWeight: '600' }}>Postavke</Text>
    </Pressable>
  )
}

const icon = (name: IconName) => ({ focused, color }: { focused: boolean; color: string }) =>
  <Icon name={name} color={color} size={26} fill={focused && name !== 'euro' ? colors.accentSoft : 'none'} width={focused ? 2.3 : 1.9} />

/** Novi zahtjev je glavna radnja klijenta, pa je u traci istaknut. */
const addIcon = () => (
  <View style={{ width: 52, height: 40, marginTop: -8, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name="plus" color="#fff" size={26} width={2.6} />
  </View>
)

/** Odabrani grad i račun klijenta, u zaglavlju svake kartice. */
function ClientHeader() {
  const { user, city } = useAuth()
  const nav = useRootNavigation()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 16 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Grad: ${city}. Promijeni`} hitSlop={6} onPress={() => nav.navigate('City')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 38, paddingLeft: 9, paddingRight: 13, borderRadius: 19, backgroundColor: colors.accentSoft }}>
        <Icon name="pin" color={colors.accent} size={18} />
        <Text style={{ fontSize: 15, fontWeight: '700', color: colors.accent }}>{city}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Postavke" hitSlop={6} onPress={() => nav.navigate('Account')}>
        <Avatar name={`${user?.firstName} ${user?.lastName}`} photoId={user?.photoId} size={38} />
      </Pressable>
    </View>
  )
}

/** Slika majstora u zaglavlju svake kartice otvara njegov profil. */
function ContractorHeader() {
  const { user } = useAuth()
  const nav = useRootNavigation()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Moj profil" hitSlop={6} onPress={() => nav.navigate('MyProfile')} style={{ marginRight: 16 }}>
      <Avatar name={`${user?.firstName} ${user?.lastName}`} photoId={user?.photoId} size={38} />
    </Pressable>
  )
}

/** Visine trake i zaglavlja ovise o rubovima uređaja (izrez kamere i donja crta na iPhoneu). */
function useTabOptions(): BottomTabNavigationOptions {
  const insets = useSafeAreaInsets()
  const bottom = Math.max(insets.bottom - 4, 8)
  return {
    tabBarActiveTintColor: colors.accent,
    tabBarInactiveTintColor: colors.muted,
    tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
    tabBarStyle: { height: 62 + bottom, paddingTop: 8, paddingBottom: bottom, backgroundColor: colors.card, borderTopColor: colors.border },
    tabBarItemStyle: { gap: 3 },
    tabBarBadgeStyle: { backgroundColor: '#d92d20', color: '#fff', fontWeight: '700', fontSize: 12 },
    headerStyle: { backgroundColor: colors.bg, height: insets.top + 60 },
    headerShadowVisible: false,
    headerTitleAlign: 'left',
    headerTitleStyle: { fontSize: 30, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  }
}

/** Broj nepročitanih poruka prikazuje se na ikoni. */
function useMessagesOptions() {
  const unread = useUnreadCount().data
  return { title: 'Poruke', tabBarIcon: icon('chat'), tabBarBadge: unread || undefined }
}

function ClientTabs() {
  const tabOptions = useTabOptions()
  const messages = useMessagesOptions()
  return (
    <Tabs.Navigator screenOptions={{ ...tabOptions, headerRight: () => <ClientHeader /> }}>
      <Tabs.Screen name="MyJobs" component={MyJobsScreen} options={{ title: 'Moji zahtjevi', tabBarLabel: 'Zahtjevi', tabBarIcon: icon('wrench') }} />
      <Tabs.Screen name="NewJob" component={NewJobTab} options={{ title: 'Novi zahtjev', tabBarIcon: addIcon }} />
      <Tabs.Screen name="Messages" component={ConversationsScreen} options={messages} />
      <Tabs.Screen name="Contractors" component={ContractorsScreen} options={{ title: 'Majstori', tabBarIcon: icon('person') }} />
    </Tabs.Navigator>
  )
}

function ContractorTabs() {
  const tabOptions = useTabOptions()
  const messages = useMessagesOptions()
  return (
    <Tabs.Navigator screenOptions={{ ...tabOptions, headerRight: () => <ContractorHeader /> }}>
      <Tabs.Screen name="BrowseJobs" component={BrowseJobsScreen} options={{ title: 'Poslovi', tabBarIcon: icon('search') }} />
      <Tabs.Screen name="MyOffers" component={MyOffersScreen} options={{ title: 'Moje ponude', tabBarLabel: 'Ponude', tabBarIcon: icon('euro') }} />
      <Tabs.Screen name="Visits" component={VisitsScreen} options={{ title: 'Moji termini', tabBarLabel: 'Termini', tabBarIcon: icon('calendar') }} />
      <Tabs.Screen name="Messages" component={ConversationsScreen} options={messages} />
    </Tabs.Navigator>
  )
}

function AdminTabs() {
  const tabOptions = useTabOptions()
  const pending = usePendingCount()
  return (
    <Tabs.Navigator screenOptions={{ ...tabOptions, headerRight: () => <SettingsButton /> }}>
      <Tabs.Screen name="AdminVerifications" component={AdminVerificationsScreen} options={{ title: 'Provjere', tabBarIcon: icon('check'), tabBarBadge: pending || undefined }} />
      <Tabs.Screen name="AdminReviews" component={AdminReviewsScreen} options={{ title: 'Recenzije', tabBarIcon: icon('star') }} />
      <Tabs.Screen name="AdminStatistics" component={AdminStatisticsScreen} options={{ title: 'Statistika', tabBarIcon: icon('chart') }} />
      <Tabs.Screen name="Contractors" component={ContractorsScreen} options={{ title: 'Majstori', tabBarIcon: icon('person') }} />
    </Tabs.Navigator>
  )
}

const tabsFor = { Client: ClientTabs, Contractor: ContractorTabs, Admin: AdminTabs }

function Root() {
  const { user, loading, offline, retry, city, askCode } = useAuth()
  if (loading) return <Loading />
  if (offline) return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 16, backgroundColor: colors.bg }}>
      <EmptyScreen scene="door" title="Nema veze s poslužiteljem" text="Ostajete prijavljeni. Aplikacija će se otvoriti čim se veza vrati." action="Pokušaj ponovno" onPress={() => { void retry() }} />
    </View>
  )
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'Natrag', headerTintColor: colors.accent, headerTitleStyle: { color: colors.text }, headerStyle: { backgroundColor: colors.bg }, headerShadowVisible: false }}>
      {!user ? (
        <>
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Register" component={RegisterScreen} options={{ headerShown: false }} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ headerShown: false }} />
        </>
      ) : !user.emailConfirmed && (user.role === 'Contractor' || askCode) ? (
        <Stack.Screen name="ConfirmEmail" component={ConfirmEmailScreen} options={{ headerShown: false }} />
      ) : user.role === 'Client' && !city ? (
        <Stack.Screen name="ChooseCity" component={CityScreen} options={{ headerShown: false }} />
      ) : (
        <>
          <Stack.Screen name="Tabs" component={tabsFor[user.role]} options={{ headerShown: false }} />
          <Stack.Screen name="City" component={CityScreen} options={{ title: 'Promjena grada' }} />
          <Stack.Screen name="Account" component={AccountScreen} options={{ title: 'Postavke' }} />
          {user.role === 'Contractor' && <Stack.Screen name="MyProfile" component={MyProfileScreen} options={{ title: 'Moj profil', headerRight: () => <SettingsButton inset={Platform.OS === 'ios' ? 8 : 16} /> }} />}
          {user.role === 'Contractor' && <Stack.Screen name="EditProfile" component={EditProfileScreen} options={({ route }) => ({ title: route.params ? sectionTitle[route.params.section] : 'Uređivanje profila' })} />}
          {user.role === 'Contractor' && <Stack.Screen name="Job" component={JobScreen} options={{ title: 'Posao' }} />}
          {user.role === 'Contractor' && <Stack.Screen name="Verification" component={VerificationScreen} options={{ title: 'Provjera profila' }} />}
          {user.role === 'Client' && <Stack.Screen name="DirectJob" component={DirectJobScreen} options={{ title: 'Zahtjev majstoru' }} />}
          <Stack.Screen name="JobOffers" component={JobOffersScreen} options={({ route }) => ({ title: route.params.title ?? 'Zahtjev' })} />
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
        <AuthProvider lastUser={lastUser}>
          <RealtimeProvider>
            <NavigationContainer ref={navigationRef} theme={theme}>
              <Root />
            </NavigationContainer>
          </RealtimeProvider>
        </AuthProvider>
      </QueryClientProvider>
      <StatusBar style="dark" />
    </SafeAreaProvider>
  )
}
