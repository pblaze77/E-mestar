import { createContext, useContext } from 'react'

export const ConnectedContext = createContext(false)
export const useRealtimeConnected = () => useContext(ConnectedContext)
