export const kg = (n: number | null | undefined) =>
  n == null ? "—" : `${n.toLocaleString("en-US", { maximumFractionDigits: n < 10 ? 3 : 1 })} kg`;

export const usd = (n: number | null | undefined) =>
  n == null ? "—" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n < 100 ? 2 : 0 });

export const signed = (n: number, fmt: (n: number) => string) => (n > 0 ? "+" : n < 0 ? "−" : "±") + fmt(Math.abs(n));

export const qty = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/, ""));
