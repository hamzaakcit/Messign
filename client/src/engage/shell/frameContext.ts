import { createContext, useContext } from 'react';

/** True inside the new frame, for the screens that bring their own section tabs in the old look (the offers list). */
const InFrame = createContext(false);

export const InFrameProvider = InFrame.Provider;
export const useInFrame = (): boolean => useContext(InFrame);
