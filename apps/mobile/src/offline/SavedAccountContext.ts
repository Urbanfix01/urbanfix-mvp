import { createContext, useContext } from 'react';

export const SavedAccountContext = createContext(false);
export const useSavedAccount = () => useContext(SavedAccountContext);
