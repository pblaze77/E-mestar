import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useNavigation } from '@react-navigation/native'
import type { Job } from './api'

/** Cjeline profila majstora koje se uređuju zasebno. */
export type ProfileSection = 'about' | 'services' | 'availability' | 'prices'

export type RootStackParamList = {
  Login: undefined
  Register: undefined
  ForgotPassword: { email: string }
  Tabs: { screen: string } | undefined
  ChooseCity: undefined
  ConfirmEmail: undefined
  City: undefined
  Account: undefined
  /** section: cjelina koja se uređuje, a bez nje popis svih */
  EditProfile: { section: ProfileSection } | undefined
  Verification: undefined
  /** posao iz popisa; prikazuje se odmah, a svježi podaci stižu u pozadini */
  Job: { job: Job }
  DirectJob: { profileId: number; name: string }
  /** edit odmah otvara uređivanje (olovka na popisu zahtjeva) */
  JobOffers: { jobId: number; title: string; edit?: boolean }
  ContractorProfile: { profileId: number; name: string }
  Chat: { jobId: number; userId: number; name: string }
}

export const useRootNavigation = () => useNavigation<NativeStackNavigationProp<RootStackParamList>>()
