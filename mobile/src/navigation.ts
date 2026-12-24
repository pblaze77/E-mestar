import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useNavigation } from '@react-navigation/native'

export type RootStackParamList = {
  Login: undefined
  Register: undefined
  ForgotPassword: { email: string }
  Tabs: { screen: string } | undefined
  ChooseCity: undefined
  ConfirmEmail: undefined
  City: undefined
  Account: undefined
  EditProfile: undefined
  Verification: undefined
  DirectJob: { profileId: number; name: string }
  JobOffers: { jobId: number; title: string }
  ContractorProfile: { profileId: number; name: string }
  Chat: { jobId: number; userId: number; name: string }
}

export const useRootNavigation = () => useNavigation<NativeStackNavigationProp<RootStackParamList>>()
