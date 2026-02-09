'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const SUMMARY_MODEL_KEY = 'mirror-table-summary-model';
const TOKEN_PRICE_KEY = 'mirror-table-token-price';
const REDACTION_KEY = 'mirror-table-redaction-enabled';

interface AppSettingsContextValue {
  summaryModel: string;
  tokenPrice: string;
  redactionEnabled: boolean;
  setSummaryModel: (value: string) => void;
  setTokenPrice: (value: string) => void;
  setRedactionEnabled: (value: boolean) => void;
}

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null);

export function AppSettingsProvider({ children }: { children: React.ReactNode }) {
  const [summaryModel, setSummaryModelState] = useState('');
  const [tokenPrice, setTokenPriceState] = useState('');
  const [redactionEnabled, setRedactionEnabledState] = useState(false);

  useEffect(() => {
    const storedSummaryModel = localStorage.getItem(SUMMARY_MODEL_KEY);
    if (storedSummaryModel) setSummaryModelState(storedSummaryModel);
    const storedTokenPrice = localStorage.getItem(TOKEN_PRICE_KEY);
    if (storedTokenPrice) setTokenPriceState(storedTokenPrice);
    const storedRedaction = localStorage.getItem(REDACTION_KEY);
    if (storedRedaction) setRedactionEnabledState(storedRedaction === 'true');
  }, []);

  const setSummaryModel = (value: string) => {
    setSummaryModelState(value);
    localStorage.setItem(SUMMARY_MODEL_KEY, value);
  };

  const setTokenPrice = (value: string) => {
    setTokenPriceState(value);
    localStorage.setItem(TOKEN_PRICE_KEY, value);
  };

  const setRedactionEnabled = (value: boolean) => {
    setRedactionEnabledState(value);
    localStorage.setItem(REDACTION_KEY, value ? 'true' : 'false');
  };

  const contextValue = useMemo(
    () => ({
      summaryModel,
      tokenPrice,
      redactionEnabled,
      setSummaryModel,
      setTokenPrice,
      setRedactionEnabled,
    }),
    [summaryModel, tokenPrice, redactionEnabled]
  );

  return <AppSettingsContext.Provider value={contextValue}>{children}</AppSettingsContext.Provider>;
}

export function useAppSettings() {
  const context = useContext(AppSettingsContext);
  if (!context) {
    throw new Error('useAppSettings must be used within AppSettingsProvider');
  }
  return context;
}
