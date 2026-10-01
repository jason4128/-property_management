/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const TABS = [
  { id: 'dashboard', label: '總資產概況', icon: 'LayoutDashboard' },
  { id: 'salary', label: '薪資記錄', icon: 'Wallet' },
  { id: 'credit-cards', label: '信用卡', icon: 'CreditCard' },
  { id: 'banks', label: '銀行存款', icon: 'Building2' },
  { id: 'stocks', label: '股票/基金', icon: 'BarChart3' },
  { id: 'insurance', label: '保險管理', icon: 'ShieldCheck' },
  { id: 'budget', label: '年度支出預算', icon: 'PieChart' },
  { id: 'tax', label: '所得稅管理', icon: 'FileText' },
  { id: 'retirement', label: '退休規劃', icon: 'Coffee' },
] as const;

export type TabId = typeof TABS[number]['id'] | 'wife-salary';

export const CATEGORIES = [
  '食', '衣', '住', '行', '育', '樂', '其他'
];

export const isStaticHost = (): boolean => {
  if (typeof window === 'undefined' || !window.location) return false;
  const host = window.location.hostname;
  return (
    host.includes('github.io') ||
    (!host.endsWith('.run.app') && !host.includes('localhost') && !host.includes('127.0.0.1'))
  );
};

export const getApiUrl = (path: string): string => {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (isStaticHost()) {
    return `https://ais-pre-57a65nhc66oq2r37z3ncz5-273535694478.asia-east1.run.app${cleanPath}`;
  }
  return cleanPath;
};

const normalizeStockSymbol = (rawSymbol: string, stockName?: string) => {
  let sym = (rawSymbol || '').trim().toUpperCase();
  if ((!sym || sym === 'NA') && stockName?.includes('主動統一台股增長')) {
    sym = '00981A';
  }
  if ((sym === '00906' || sym === 'NA' || !sym) && stockName?.includes('台新美國電力基建')) {
    sym = '009805';
  }
  const cleanTw = sym.replace(/\.TW[O]?$/i, '');
  const isTw = /^\d{4,6}[A-Z]?$/.test(cleanTw);
  return { sym, cleanTw, isTw };
};

const getRecentStartDate = (daysAgo = 20): string => {
  const d = new Date(Date.now() - daysAgo * 86400 * 1000);
  return d.toISOString().split('T')[0];
};

const fetchViaYahooProxy = async (yfSymbol: string, queryParams = 'range=5d&interval=1d') => {
  const targetUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yfSymbol)}?${queryParams}`;
  const proxyUrls = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
    `https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`
  ];

  for (const url of proxyUrls) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = await res.json();
      const parsed = json?.contents ? JSON.parse(json.contents) : json;
      const result = parsed?.chart?.result?.[0];
      if (result) return result;
    } catch (e) {
      // try next proxy
    }
  }
  return null;
};

export const fetchStockQuoteUniversal = async (rawSymbol: string, stockName?: string): Promise<any | null> => {
  const { sym, cleanTw, isTw } = normalizeStockSymbol(rawSymbol, stockName);
  if (!sym || sym === 'NA') return null;

  // 1. If running on local/AI Studio server (not GitHub Pages), try local backend first
  if (!isStaticHost()) {
    try {
      const res = await fetch(`/api/stock/${encodeURIComponent(sym)}`);
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data.regularMarketPrice === 'number') {
          return data;
        }
      }
    } catch (e) {
      // Fall through to client-side CORS-friendly fetch
    }
  }

  // 2. Client-side CORS-friendly fetch via FinMind API (supports Access-Control-Allow-Origin: *)
  try {
    const dataset = isTw ? 'TaiwanStockPrice' : 'USStockPrice';
    const dataId = isTw ? cleanTw : sym;
    const startDate = getRecentStartDate(25);
    const fmUrl = `https://api.finmindtrade.com/api/v4/data?dataset=${dataset}&data_id=${encodeURIComponent(dataId)}&start_date=${startDate}`;
    const fmRes = await fetch(fmUrl);
    if (fmRes.ok) {
      const fmJson = await fmRes.json();
      const rows = fmJson?.data;
      if (Array.isArray(rows) && rows.length > 0) {
        const latest = rows[rows.length - 1];
        const prev = rows.length > 1 ? rows[rows.length - 2] : latest;
        const closePrice = Number(latest.close ?? latest.Close ?? 0);
        const prevClose = Number(prev.close ?? prev.Close ?? closePrice);
        if (closePrice > 0) {
          const change = closePrice - prevClose;
          const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;
          return {
            symbol: sym,
            shortName: stockName || sym,
            regularMarketPrice: closePrice,
            regularMarketChange: change,
            regularMarketChangePercent: changePct,
            currency: isTw ? 'TWD' : 'USD'
          };
        }
      }
    }
  } catch (e) {
    // Fall through to Yahoo proxy
  }

  // 3. Fallback: Yahoo Finance v8 chart via CORS proxy
  const candidates = isTw ? [`${cleanTw}.TW`, `${cleanTw}.TWO`] : [sym];
  for (const candidate of candidates) {
    const result = await fetchViaYahooProxy(candidate, 'range=5d&interval=1d');
    if (result?.meta?.regularMarketPrice) {
      const price = Number(result.meta.regularMarketPrice);
      const prevClose = Number(result.meta.chartPreviousClose || result.meta.previousClose || price);
      const change = price - prevClose;
      const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;
      return {
        symbol: sym,
        shortName: result.meta.shortName || result.meta.longName || stockName || sym,
        regularMarketPrice: price,
        regularMarketChange: change,
        regularMarketChangePercent: changePct,
        currency: result.meta.currency || (isTw ? 'TWD' : 'USD')
      };
    }
  }

  return null;
};

export const fetchStockDividendsUniversal = async (rawSymbol: string, stockName?: string): Promise<any | null> => {
  const { sym, cleanTw, isTw } = normalizeStockSymbol(rawSymbol, stockName);
  if (!sym || sym === 'NA') return null;

  // 1. If running on local/AI Studio server, try local backend first
  if (!isStaticHost()) {
    try {
      const res = await fetch(`/api/stock/dividends/${encodeURIComponent(sym)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.events?.dividends) return data;
      }
    } catch (e) {
      // Fall through
    }
  }

  // 2. For Taiwan stocks, use FinMind TaiwanStockDividendResult (native CORS *)
  if (isTw) {
    try {
      const fmUrl = `https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockDividendResult&data_id=${encodeURIComponent(cleanTw)}&start_date=2021-01-01`;
      const fmRes = await fetch(fmUrl);
      if (fmRes.ok) {
        const fmJson = await fmRes.json();
        const rows = fmJson?.data;
        if (Array.isArray(rows) && rows.length > 0) {
          const dividends: Record<string, { amount: number; date: string }> = {};
          rows.forEach((r: any, idx: number) => {
            const amt = Number(r.stock_and_cache_dividend || 0);
            if (amt > 0 && r.date) {
              dividends[String(idx)] = { amount: amt, date: r.date };
            }
          });
          if (Object.keys(dividends).length > 0) {
            return { events: { dividends }, meta: { symbol: sym } };
          }
        }
      }
    } catch (e) {
      // Fall through
    }
  }

  // 3. Fallback: Yahoo Finance v8 chart with events=div via CORS proxy
  const candidates = isTw ? [`${cleanTw}.TW`, `${cleanTw}.TWO`] : [sym];
  for (const candidate of candidates) {
    const result = await fetchViaYahooProxy(candidate, 'range=5y&interval=1d&events=div');
    if (result) {
      return { events: result.events || {}, meta: result.meta || {} };
    }
  }

  return null;
};

export const fetchStockHistoryUniversal = async (rawSymbol: string): Promise<any[] | null> => {
  const { sym, cleanTw, isTw } = normalizeStockSymbol(rawSymbol);
  if (!sym || sym === 'NA') return null;

  if (!isStaticHost()) {
    try {
      const res = await fetch(`/api/stock/history/${encodeURIComponent(sym)}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) return data;
      }
    } catch (e) {
      // Fall through
    }
  }

  try {
    const dataset = isTw ? 'TaiwanStockPrice' : 'USStockPrice';
    const dataId = isTw ? cleanTw : sym;
    const startDate = getRecentStartDate(365);
    const fmUrl = `https://api.finmindtrade.com/api/v4/data?dataset=${dataset}&data_id=${encodeURIComponent(dataId)}&start_date=${startDate}`;
    const fmRes = await fetch(fmUrl);
    if (fmRes.ok) {
      const fmJson = await fmRes.json();
      const rows = fmJson?.data;
      if (Array.isArray(rows) && rows.length > 0) {
        return rows.map((r: any) => ({
          date: r.date,
          close: Number(r.close ?? r.Close ?? 0),
          open: Number(r.open ?? r.Open ?? 0),
          high: Number(r.max ?? r.High ?? 0),
          low: Number(r.min ?? r.Low ?? 0),
          volume: Number(r.Trading_Volume ?? r.Volume ?? 0)
        }));
      }
    }
  } catch (e) {
    // ignore
  }

  return null;
};
