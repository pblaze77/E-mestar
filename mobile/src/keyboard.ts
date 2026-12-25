import { useEffect, useState } from 'react'
import { Keyboard, Platform } from 'react-native'

/** Je li tipkovnica otvorena; uz animate se promjena rasporeda pomiče zajedno s njom. */
export function useKeyboardOpen(animate = false) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const ios = Platform.OS === 'ios'
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', e => { if (animate) Keyboard.scheduleLayoutAnimation(e); setOpen(true) })
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', e => { if (animate) Keyboard.scheduleLayoutAnimation(e); setOpen(false) })
    return () => { show.remove(); hide.remove() }
  }, [animate])
  return open
}
