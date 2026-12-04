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

export async function loadGmailSettingsFromFirestore(uid?: string): Promise<GmailBillSettingsDoc | null> {
  const candidates = Array.from(
    new Set([uid, '9fJCbAnrFGeaG8IAOsUcp3XeUcf2', 'default-user'].filter(Boolean) as string[])
  );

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
  const candidates = Array.from(
    new Set([uid, '9fJCbAnrFGeaG8IAOsUcp3XeUcf2', 'default-user'].filter(Boolean) as string[])
  );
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
