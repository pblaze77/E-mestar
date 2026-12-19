import * as Haptics from 'expo-haptics'

/** Kratka vibracija kad važna radnja uspije. Uređaj bez vibracije to preskače. */
export const successHaptic = () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}) }
