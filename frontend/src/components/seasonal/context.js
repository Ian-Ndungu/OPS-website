import { createContext, useContext } from 'react'

export const SeasonalContext = createContext(null)
export const useSeasonal = () => useContext(SeasonalContext)
