export const walletKeys = {
  all: ["wallet"] as const,
  summary: (currency: string) => [...walletKeys.all, "summary", currency] as const,
  transactions: (currency: string, page: number) => [...walletKeys.all, "transactions", currency, page] as const,
};