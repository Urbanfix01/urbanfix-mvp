import { createContext, useContext } from 'react';

export const OpenOfixChatContext = createContext(() => {});

export function useOpenOfixChat() {
  return useContext(OpenOfixChatContext);
}
