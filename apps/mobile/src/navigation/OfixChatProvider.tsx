import React, { useCallback, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import type { OfixAction } from '../assistant/ofixGuide';
import { ProjectOwnerContext } from '../projects/ProjectSession';
import OfixChat from '../screens/flow/OfixChat';
import type { MobileAudience } from '../utils/audience';
import { OpenOfixChatContext } from './ofixChatContext';

export function OfixChatProvider({ children, audience, appActions, onAction }: PropsWithChildren<{
  audience: MobileAudience;
  appActions: boolean;
  onAction: (action: OfixAction) => void;
}>) {
  const owner = useContext(ProjectOwnerContext);
  const scope = JSON.stringify([owner, audience, appActions]);
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const open = useCallback(() => setOpenedFor(scope), [scope]);
  const close = useCallback(() => setOpenedFor(null), []);
  const visible = openedFor === scope;
  useEffect(() => {
    setOpenedFor(current => current === scope ? current : null);
  }, [scope]);

  return <OpenOfixChatContext.Provider value={open}>
    {children}
    <OfixChat key={scope} visible={visible} owner={appActions ? owner : null} signedIn={Boolean(owner)}
      audience={audience} onClose={close} onAction={action => { close(); onAction(action); }} />
  </OpenOfixChatContext.Provider>;
}
