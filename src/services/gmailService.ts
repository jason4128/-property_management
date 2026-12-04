import { GoogleAuthProvider, signInWithPopup, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import firebaseConfig from '../../firebase-applet-config.json';

export const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
];

// In-memory access token cache ONLY (never persist OAuth access tokens to localStorage/sessionStorage)
let cachedGmailAccessToken: string | null = null;
let cachedGmailTokenExpiresAt = 0;

export const setGmailAccessToken = (token: string | null, expiresInSeconds = 3300) => {
  cachedGmailAccessToken = token;
  cachedGmailTokenExpiresAt = token ? Date.now() + expiresInSeconds * 1000 : 0;
};

export const getGmailAccessToken = (): string | null => {
  if (cachedGmailAccessToken && cachedGmailTokenExpiresAt && Date.now() > cachedGmailTokenExpiresAt) {
    cachedGmailAccessToken = null;
    cachedGmailTokenExpiresAt = 0;
  }
  return cachedGmailAccessToken;
};

export const clearGmailAccessToken = () => {
  cachedGmailAccessToken = null;
  cachedGmailTokenExpiresAt = 0;
};

let gsiScriptPromise: Promise<boolean> | null = null;

function ensureGsiLoaded(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve(true);
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise(resolve => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean((window as any).google?.accounts?.oauth2)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean((window as any).google?.accounts?.oauth2));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  return gsiScriptPromise;
}

/**
 * Attempts silent in-memory OAuth token acquisition for an already-authorized Google user
 * without showing an interactive consent popup. Returns null cleanly if browser/origin requires interactive login.
 */
export async function trySilentGmailConnect(emailHint?: string): Promise<string | null> {
  const existing = getGmailAccessToken();
  if (existing) return existing;

  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  const hint = emailHint || auth.currentUser?.email || undefined;
  if (!clientId || !hint || hint === 'guest@example.com') return null;

  try {
    const loaded = await Promise.race([
      ensureGsiLoaded(),
      new Promise<boolean>(res => setTimeout(() => res(false), 2500)),
    ]);
    if (!loaded || !(window as any).google?.accounts?.oauth2) return null;

    return await new Promise<string | null>(resolve => {
      let settled = false;
      const done = (token: string | null) => {
        if (settled) return;
        settled = true;
        resolve(token);
      };

      const timer = setTimeout(() => done(null), 3000);

      try {
        const tokenClient = (window as any).google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: GMAIL_SCOPES.join(' '),
          hint,
          prompt: '',
          callback: (resp: any) => {
            clearTimeout(timer);
            if (resp?.access_token && !resp?.error) {
              setGmailAccessToken(resp.access_token, Number(resp.expires_in) || 3300);
              done(resp.access_token);
            } else {
              done(null);
            }
          },
          error_callback: () => {
            clearTimeout(timer);
            done(null);
          },
        });
        tokenClient.requestAccessToken({ prompt: '', hint });
      } catch {
        clearTimeout(timer);
        done(null);
      }
    });
  } catch {
    return null;
  }
}

export const connectGmailWithGoogle = async (options?: {
  forceConsent?: boolean;
}): Promise<{ user: FirebaseUser; accessToken: string }> => {
  const provider = new GoogleAuthProvider();
  GMAIL_SCOPES.forEach(scope => provider.addScope(scope));

  if (options?.forceConsent) {
    provider.setCustomParameters({ prompt: 'consent select_account' });
  } else if (auth.currentUser?.email && auth.currentUser.email !== 'guest@example.com') {
    provider.setCustomParameters({ login_hint: auth.currentUser.email });
  }

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('未能取得 Gmail 存取憑證，請確認您已勾選讀取 Gmail 權限。');
  }
  setGmailAccessToken(credential.accessToken);
  return { user: result.user, accessToken: credential.accessToken };
};

export interface BankMailRule {
  id: string;
  bankName: string;
  senderQuery?: string;
  subjectQuery: string;
  sampleTitle: string;
  targetCardId?: string;
  pdfPassword?: string;
  enabled: boolean;
}

export interface GmailBillSettingsDoc {
  rules: BankMailRule[];
  fallbackPassword?: string;
  updatedAt?: string;
}

export interface ImportedEmailRecord {
  messageId: string;
  importedAt: string;
  bankName: string;
  month: string;
  amount: number;
  cardId: string;
  txCount: number;
}

export interface BankDepositMailRule {
  id: string;
  bankName: string;
  senderQuery: string;
  subjectQuery: string;
  sampleTitle: string;
  targetAccountId?: string;
  pdfPassword?: string;
  enabled: boolean;
}

export interface GmailDepositSettingsDoc {
  rules: BankDepositMailRule[];
  fallbackPassword?: string;
  updatedAt?: string;
}

export interface ImportedDepositEmailRecord {
  messageId: string;
  importedAt: string;
  bankName: string;
  month: string;
  accountCount: number;
  endingBalanceSum: number;
  txCount: number;
}

const getConfigCandidates = (uid?: string) =>
  Array.from(
    new Set(
      [uid, '7VkTK4Ty5NZ9QmbbulQzkZ5cm8N2', '9fJCbAnrFGeaG8IAOsUcp3XeUcf2', 'default-user'].filter(
        Boolean
      ) as string[]
    )
  );

export async function loadGmailSettingsFromFirestore(uid?: string): Promise<GmailBillSettingsDoc | null> {
  const candidates = getConfigCandidates(uid);

  for (const docId of candidates) {
    try {
      const snap = await getDoc(doc(db, 'userConfigs', docId));
      if (snap.exists()) {
        const data = snap.data();
        if (data?.gmailBillSettings && Array.isArray(data.gmailBillSettings.rules)) {
          return data.gmailBillSettings as GmailBillSettingsDoc;
        }
      }
    } catch {
      // ignore and try next candidate
    }
  }
  return null;
}

export async function saveGmailSettingsToFirestore(
  uid: string | undefined,
  settings: GmailBillSettingsDoc
): Promise<void> {
  const configDocId = uid && uid !== 'default-user' ? uid : 'default-user';
  const cleanedRules = settings.rules.map(r => ({
    id: r.id,
    bankName: r.bankName,
    senderQuery: r.senderQuery || '',
    subjectQuery: r.subjectQuery,
    sampleTitle: r.sampleTitle || '',
    targetCardId: r.targetCardId || '',
    pdfPassword: r.pdfPassword || '',
    enabled: Boolean(r.enabled),
  }));

  await setDoc(
    doc(db, 'userConfigs', configDocId),
    {
      gmailBillSettings: {
        rules: cleanedRules,
        fallbackPassword: settings.fallbackPassword || '',
        updatedAt: new Date().toISOString(),
      },
    },
    { merge: true }
  );
}

export async function loadImportedGmailHistory(
  uid?: string
): Promise<Record<string, ImportedEmailRecord>> {
  const candidates = getConfigCandidates(uid);
  const merged: Record<string, ImportedEmailRecord> = {};

  for (const docId of candidates) {
    try {
      const snap = await getDoc(doc(db, 'userConfigs', docId));
      if (snap.exists()) {
        const map = snap.data()?.gmailImportedEmails;
        if (map && typeof map === 'object') {
          Object.entries(map).forEach(([msgId, rec]: [string, any]) => {
            if (!merged[msgId] && rec && typeof rec === 'object') {
              merged[msgId] = rec as ImportedEmailRecord;
            }
          });
        }
      }
    } catch {
      // ignore
    }
  }
  return merged;
}

export async function saveImportedGmailHistory(
  uid: string | undefined,
  records: ImportedEmailRecord[]
): Promise<void> {
  if (!records.length) return;
  const configDocId = uid && uid !== 'default-user' ? uid : 'default-user';
  const existing = await loadImportedGmailHistory(uid);
  const nextMap: Record<string, ImportedEmailRecord> = { ...existing };

  records.forEach(r => {
    if (r.messageId) {
      nextMap[r.messageId] = r;
    }
  });

  await setDoc(
    doc(db, 'userConfigs', configDocId),
    { gmailImportedEmails: nextMap },
    { merge: true }
  );
}

export async function loadGmailDepositSettingsFromFirestore(
  uid?: string
): Promise<GmailDepositSettingsDoc | null> {
  const candidates = getConfigCandidates(uid);
  let fallbackFromBillSettings = '';

  for (const docId of candidates) {
    try {
      const snap = await getDoc(doc(db, 'userConfigs', docId));
      if (snap.exists()) {
        const data = snap.data();
        if (!fallbackFromBillSettings && data?.gmailBillSettings?.fallbackPassword) {
          fallbackFromBillSettings = String(data.gmailBillSettings.fallbackPassword);
        }
        if (data?.gmailDepositSettings && Array.isArray(data.gmailDepositSettings.rules)) {
          const docSettings = data.gmailDepositSettings as GmailDepositSettingsDoc;
          return {
            ...docSettings,
            fallbackPassword: docSettings.fallbackPassword || fallbackFromBillSettings,
          };
        }
      }
    } catch {
      // ignore and try next candidate
    }
  }

  if (fallbackFromBillSettings) {
    return {
      rules: [],
      fallbackPassword: fallbackFromBillSettings,
    };
  }
  return null;
}

export async function saveGmailDepositSettingsToFirestore(
  uid: string | undefined,
  settings: GmailDepositSettingsDoc
): Promise<void> {
  const configDocId = uid && uid !== 'default-user' ? uid : 'default-user';
  const cleanedRules = settings.rules.map(r => ({
    id: r.id,
    bankName: r.bankName,
    senderQuery: r.senderQuery || '',
    subjectQuery: r.subjectQuery || '',
    sampleTitle: r.sampleTitle || '',
    targetAccountId: r.targetAccountId || '',
    pdfPassword: r.pdfPassword || '',
    enabled: Boolean(r.enabled),
  }));

  await setDoc(
    doc(db, 'userConfigs', configDocId),
    {
      gmailDepositSettings: {
        rules: cleanedRules,
        fallbackPassword: settings.fallbackPassword || '',
        updatedAt: new Date().toISOString(),
      },
    },
    { merge: true }
  );
}

export async function loadImportedDepositGmailHistory(
  uid?: string
): Promise<Record<string, ImportedDepositEmailRecord>> {
  const candidates = getConfigCandidates(uid);
  const merged: Record<string, ImportedDepositEmailRecord> = {};

  for (const docId of candidates) {
    try {
      const snap = await getDoc(doc(db, 'userConfigs', docId));
      if (snap.exists()) {
        const map = snap.data()?.gmailDepositImportedEmails;
        if (map && typeof map === 'object') {
          Object.entries(map).forEach(([msgId, rec]: [string, any]) => {
            if (!merged[msgId] && rec && typeof rec === 'object') {
              merged[msgId] = rec as ImportedDepositEmailRecord;
            }
          });
        }
      }
    } catch {
      // ignore
    }
  }
  return merged;
}

export async function saveImportedDepositGmailHistory(
  uid: string | undefined,
  records: ImportedDepositEmailRecord[]
): Promise<void> {
  if (!records.length) return;
  const configDocId = uid && uid !== 'default-user' ? uid : 'default-user';
  const existing = await loadImportedDepositGmailHistory(uid);
  const nextMap: Record<string, ImportedDepositEmailRecord> = { ...existing };

  records.forEach(r => {
    if (r.messageId) {
      nextMap[r.messageId] = r;
    }
  });

  await setDoc(
    doc(db, 'userConfigs', configDocId),
    { gmailDepositImportedEmails: nextMap },
    { merge: true }
  );
}

export function buildGmailSearchQuery(params: {
  senderQuery?: string;
  subjectQuery?: string;
}): string {
  const parts: string[] = [];
  const rawSender = (params.senderQuery || '').trim();
  const rawSubject = (params.subjectQuery || '').trim();

  if (rawSender) {
    // Allow comma or " OR " separated multiple senders; quote phrases containing spaces or CJK names
    const senderTerms = rawSender
      .split(/\s*,\s*|\s+OR\s+/i)
      .map(s => s.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);
    if (senderTerms.length === 1) {
      parts.push(`from:"${senderTerms[0]}"`);
    } else if (senderTerms.length > 1) {
      parts.push(`from:(${senderTerms.map(t => `"${t}"`).join(' OR ')})`);
    }
  }

  if (rawSubject) {
    parts.push(`subject:(${rawSubject})`);
  }

  return parts.join(' ').trim();
}

export const DEFAULT_BANK_MAIL_RULES: BankMailRule[] = [
  {
    id: 'ubot',
    bankName: '聯邦銀行',
    subjectQuery: '聯邦銀行信用卡電子帳單',
    sampleTitle: '聯邦銀行信用卡電子帳單(2026年08月)',
    enabled: true,
  },
  {
    id: 'taishin',
    bankName: '台新銀行',
    subjectQuery: '台新信用卡電子帳單',
    sampleTitle: '台新信用卡電子帳單 2026年8月',
    enabled: true,
  },
  {
    id: 'cathay',
    bankName: '國泰世華',
    subjectQuery: '國泰世華銀行信用卡 電子帳單',
    sampleTitle: '國泰世華銀行信用卡2026年9月電子帳單',
    enabled: true,
  },
  {
    id: 'dbs',
    bankName: '星展銀行',
    subjectQuery: '星展銀行 信用卡電子對帳單',
    sampleTitle: '星展銀行(台灣)信用卡電子對帳單-2026年11月份',
    enabled: true,
  },
  {
    id: 'esun',
    bankName: '玉山銀行',
    subjectQuery: '玉山銀行 信用卡電子帳單',
    sampleTitle: '玉山銀行2026年10月信用卡電子帳單',
    enabled: true,
  },
  {
    id: 'ctbc',
    bankName: '中國信託',
    subjectQuery: '中國信託信用卡電子帳單',
    sampleTitle: '中國信託信用卡電子帳單 11510',
    enabled: true,
  },
];

export const DEFAULT_BANK_DEPOSIT_MAIL_RULES: BankDepositMailRule[] = [
  {
    id: 'landbank_dep',
    bankName: '土地銀行',
    senderQuery: '土地銀行客戶訊息通知平台',
    subjectQuery: '臺灣土地銀行數位存款帳戶交易明細',
    sampleTitle: '臺灣土地銀行數位存款帳戶交易明細',
    enabled: true,
  },
  {
    id: 'huanan_dep',
    bankName: '華南銀行',
    senderQuery: '華南銀行綜合對帳單',
    subjectQuery: '綜合對帳單',
    sampleTitle: '115年10月綜合對帳單(E*******53)',
    enabled: true,
  },
  {
    id: 'scsb_dep',
    bankName: '上海商銀',
    senderQuery: '上海商業儲蓄銀行',
    subjectQuery: '上海商銀 綜合對帳單',
    sampleTitle: '2026年10月份 上海商銀PDF版綜合對帳單',
    enabled: true,
  },
  {
    id: 'bot_dep',
    bankName: '臺灣銀行',
    senderQuery: '臺灣銀行',
    subjectQuery: '臺灣銀行無摺戶存款',
    sampleTitle: '臺灣銀行無摺戶存款（含數存）對帳單2026年10月',
    enabled: true,
  },
  {
    id: 'mega_dep',
    bankName: '兆豐銀行',
    senderQuery: '兆豐銀行',
    subjectQuery: '兆豐銀行對帳單',
    sampleTitle: '兆豐銀行對帳單 2026年09月',
    enabled: true,
  },
  {
    id: 'taishin_dep',
    bankName: '台新銀行',
    senderQuery: '台新銀行',
    subjectQuery: '台新銀行綜合對帳單',
    sampleTitle: '台新銀行綜合對帳單 2026年9月份',
    enabled: true,
  },
  {
    id: 'sinopac_dep',
    bankName: '永豐銀行',
    senderQuery: '永豐銀行',
    subjectQuery: '永豐銀行 電子綜合對帳單',
    sampleTitle: '李龍傑君 永豐銀行2026年10月份電子綜合對帳單',
    enabled: true,
  },
  {
    id: 'first_dep',
    bankName: '第一銀行',
    senderQuery: 'fcbsms.adm@mail.firstbank.com.tw',
    subjectQuery: '第一銀行 綜合業務對帳單',
    sampleTitle: '第一銀行 115 年 10 月綜合業務對帳單',
    enabled: true,
  },
  {
    id: 'ubot_nnb_dep',
    bankName: '聯邦銀行 (New New Bank)',
    senderQuery: 'New New Bank',
    subjectQuery: 'New New Bank 綜合對帳單',
    sampleTitle: 'New New Bank 115年9月綜合對帳單',
    enabled: true,
  },
];

export interface GmailPdfAttachment {
  attachmentId: string;
  filename: string;
  mimeType: string;
  size: number;
}

export interface GmailBillEmailMeta {
  messageId: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  bodyText: string;
  inferredMonth: string | null;
  pdfAttachments: GmailPdfAttachment[];
}

export function parseMonthFromSubject(subject: string): string | null {
  if (!subject) return null;

  // 1. 西元年+月：2026年08月、2026年8月、2026年11月份、2026/08、2026-08
  const adMatch = subject.match(/(20\d{2})\s*[年/\-.]\s*(1[0-2]|0?[1-9])\s*月?/);
  if (adMatch) {
    return `${adMatch[1]}-${adMatch[2].padStart(2, '0')}`;
  }

  // 2. 民國年+月：115年10月、115年8月
  const rocSlashMatch = subject.match(/(1[0-3]\d)\s*[年/\-.]\s*(1[0-2]|0?[1-9])\s*月?/);
  if (rocSlashMatch) {
    const adYear = Number(rocSlashMatch[1]) + 1911;
    return `${adYear}-${rocSlashMatch[2].padStart(2, '0')}`;
  }

  // 3. 民國5碼：如 11510 (民國115年10月)
  const rocCompactMatch = subject.match(/(?<!\d)(1[0-3]\d)(0[1-9]|1[0-2])(?!\d)/);
  if (rocCompactMatch) {
    const adYear = Number(rocCompactMatch[1]) + 1911;
    return `${adYear}-${rocCompactMatch[2]}`;
  }

  return null;
}

function decodeBase64UrlToString(b64url: string): string {
  if (!b64url) return '';
  try {
    const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4;
    const padded = pad ? b64 + '='.repeat(4 - pad) : b64;
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

export function decodeBase64UrlToUint8Array(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4;
  const padded = pad ? b64 + '='.repeat(4 - pad) : b64;
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPartsRecursive(
  part: any,
  attachments: GmailPdfAttachment[],
  textChunks: string[],
  htmlChunks: string[]
) {
  if (!part) return;
  const mime = (part.mimeType || '').toLowerCase();
  const filename = part.filename || '';

  if ((mime === 'application/pdf' || filename.toLowerCase().endsWith('.pdf')) && part.body?.attachmentId) {
    attachments.push({
      attachmentId: part.body.attachmentId,
      filename: filename || 'statement.pdf',
      mimeType: part.mimeType || 'application/pdf',
      size: part.body.size || 0,
    });
  } else if (mime === 'text/plain' && part.body?.data) {
    textChunks.push(decodeBase64UrlToString(part.body.data));
  } else if (mime === 'text/html' && part.body?.data) {
    htmlChunks.push(stripHtmlTags(decodeBase64UrlToString(part.body.data)));
  }

  if (Array.isArray(part.parts)) {
    part.parts.forEach((child: any) => extractPartsRecursive(child, attachments, textChunks, htmlChunks));
  }
}

export class GmailAuthExpiredError extends Error {
  constructor(message = 'Gmail 授權已過期，請重新連結 Google 帳號。') {
    super(message);
    this.name = 'GmailAuthExpiredError';
  }
}

async function gmailFetchJson(url: string, accessToken: string) {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (res.status === 401 || res.status === 403) {
    if (res.status === 401) {
      clearGmailAccessToken();
      throw new GmailAuthExpiredError();
    }
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || '沒有讀取 Gmail 的權限，請重新授權並勾選 Gmail 權限。');
  }
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || `Gmail API 錯誤 (${res.status})`);
  }
  return res.json();
}

export async function searchGmailMessages(
  accessToken: string,
  queryStr: string,
  maxResults = 15
): Promise<GmailBillEmailMeta[]> {
  const params = new URLSearchParams({
    q: queryStr,
    maxResults: String(maxResults),
  });
  const listData = await gmailFetchJson(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    accessToken
  );

  const messages: { id: string; threadId: string }[] = listData.messages || [];
  if (messages.length === 0) return [];

  const details = await Promise.all(
    messages.map(async (m) => {
      const msg = await gmailFetchJson(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=full`,
        accessToken
      );
      const headers: { name: string; value: string }[] = msg.payload?.headers || [];
      const getHeader = (name: string) =>
        headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      const subject = getHeader('Subject');
      const from = getHeader('From');
      const date = getHeader('Date');

      const attachments: GmailPdfAttachment[] = [];
      const textChunks: string[] = [];
      const htmlChunks: string[] = [];
      extractPartsRecursive(msg.payload, attachments, textChunks, htmlChunks);

      const bodyText = (textChunks.join('\n') || htmlChunks.join('\n')).slice(0, 6000);

      return {
        messageId: msg.id,
        threadId: msg.threadId,
        subject,
        from,
        date,
        snippet: msg.snippet || '',
        bodyText,
        inferredMonth: parseMonthFromSubject(subject),
        pdfAttachments: attachments,
      } as GmailBillEmailMeta;
    })
  );

  return details;
}

export async function fetchGmailAttachmentBytes(
  accessToken: string,
  messageId: string,
  attachmentId: string
): Promise<Uint8Array> {
  const data = await gmailFetchJson(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}/attachments/${attachmentId}`,
    accessToken
  );
  if (!data?.data) {
    throw new Error('附件內容為空');
  }
  return decodeBase64UrlToUint8Array(data.data);
}
