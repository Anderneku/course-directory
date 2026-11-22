"use client";

import { createContext, useContext, type ReactNode } from "react";

const TelegramInitDataContext = createContext<string | null>(null);

type TelegramAuthProviderProps = {
  initData: string;
  children: ReactNode;
};

export function TelegramAuthProvider({
  initData,
  children,
}: TelegramAuthProviderProps) {
  return (
    <TelegramInitDataContext.Provider value={initData}>
      {children}
    </TelegramInitDataContext.Provider>
  );
}

export function useTelegramInitData() {
  return useContext(TelegramInitDataContext);
}
