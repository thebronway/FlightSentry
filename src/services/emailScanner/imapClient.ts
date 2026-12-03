import net from 'net';
import { ImapFlow } from 'imapflow';
import { ImapAccount } from '../../types';
import { assertSafeResolvedHost } from '../ssrfDnsGuard';

export interface ImapConnectionConfig {
  host: string;
  port: number;
  tls: boolean;
  username: string;
  password: string;
  folder: string;
}

export interface MailboxProbeResult {
  uidValidity: number | null;
  uidNext: number;
  exists: number;
}

export interface FetchedRawEmail {
  uid: number;
  source: Buffer;
  internalDate: Date | null;
}

export interface FetchNewMessagesResult {
  messages: FetchedRawEmail[];
  nextLastUid: number;
  uidValidity: number | null;
  baselineReset: boolean;
}

function createImapClient(config: ImapConnectionConfig, pinnedHost: string): ImapFlow {
  const originalHost = config.host.trim();
  return new ImapFlow({
    host: pinnedHost,
    port: config.port,
    secure: config.tls,
    servername: net.isIP(originalHost) === 0 ? originalHost : undefined,
    auth: {
      user: config.username,
      pass: config.password,
    },
    logger: false,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
  });
}

async function safeLogout(client: ImapFlow): Promise<void> {
  try {
    await client.logout();
  } catch {
    try {
      client.close();
    } catch {
      // Ignore close errors
    }
  }
}

export async function probeMailbox(config: ImapConnectionConfig): Promise<MailboxProbeResult> {
  const resolvedRecords = await assertSafeResolvedHost(config.host);
  const client = createImapClient(config, resolvedRecords[0].address);
  try {
    await client.connect();
    const targetFolder = (config.folder || 'INBOX').trim() || 'INBOX';
    const lock = await client.getMailboxLock(targetFolder);
    try {
      const mailbox = client.mailbox;
      if (!mailbox || typeof mailbox === 'boolean') {
        throw new Error(`Unable to open mailbox folder "${targetFolder}"`);
      }
      const uidValidity = mailbox.uidValidity != null ? Number(mailbox.uidValidity) : null;
      const uidNext = mailbox.uidNext != null ? Number(mailbox.uidNext) : 1;
      const exists = mailbox.exists != null ? Number(mailbox.exists) : 0;
      return {
        uidValidity,
        uidNext,
        exists,
      };
    } finally {
      lock.release();
    }
  } finally {
    await safeLogout(client);
  }
}

export async function fetchNewMessages(
  account: ImapAccount,
  plaintextPassword: string,
  maxMessages = 50
): Promise<FetchNewMessagesResult> {
  const resolvedRecords = await assertSafeResolvedHost(account.host);
  const client = createImapClient(
    {
      host: account.host,
      port: account.port,
      tls: account.tls === 1,
      username: account.username,
      password: plaintextPassword,
      folder: account.folder || 'INBOX',
    },
    resolvedRecords[0].address
  );

  try {
    await client.connect();
    const targetFolder = (account.folder || 'INBOX').trim() || 'INBOX';
    const lock = await client.getMailboxLock(targetFolder);

    try {
      const mailbox = client.mailbox;
      if (!mailbox || typeof mailbox === 'boolean') {
        throw new Error(`Unable to open mailbox folder "${targetFolder}"`);
      }

      const serverUidValidity = mailbox.uidValidity != null ? Number(mailbox.uidValidity) : null;
      const serverUidNext = mailbox.uidNext != null ? Number(mailbox.uidNext) : 1;

      // If UIDVALIDITY changed (e.g. mailbox rebuilt), re-baseline to serverUidNext - 1 so no historical backfill occurs
      if (
        account.uidValidity !== null &&
        account.uidValidity !== undefined &&
        serverUidValidity !== null &&
        serverUidValidity !== account.uidValidity
      ) {
        return {
          messages: [],
          nextLastUid: Math.max(0, serverUidNext - 1),
          uidValidity: serverUidValidity,
          baselineReset: true,
        };
      }

      // No new messages have arrived since lastUid
      if (serverUidNext <= account.lastUid + 1) {
        return {
          messages: [],
          nextLastUid: account.lastUid,
          uidValidity: serverUidValidity,
          baselineReset: false,
        };
      }

      const range = `${account.lastUid + 1}:*`;
      const rawUids = await client.search({ uid: range }, { uid: true });
      const candidateUids = (Array.isArray(rawUids) ? rawUids : [])
        .filter((uid): uid is number => typeof uid === 'number' && uid > account.lastUid)
        .sort((a, b) => a - b)
        .slice(0, maxMessages);

      if (candidateUids.length === 0) {
        return {
          messages: [],
          nextLastUid: account.lastUid,
          uidValidity: serverUidValidity,
          baselineReset: false,
        };
      }

      const messages: FetchedRawEmail[] = [];
      const uidSequence = candidateUids.join(',');

      for await (const msg of client.fetch(
        uidSequence,
        { uid: true, source: true, internalDate: true },
        { uid: true }
      )) {
        if (!msg.uid || msg.uid <= account.lastUid) {
          continue;
        }

        const internalDate =
          msg.internalDate instanceof Date
            ? msg.internalDate
            : msg.internalDate
            ? new Date(msg.internalDate)
            : null;

        if (msg.source && Buffer.isBuffer(msg.source)) {
          messages.push({
            uid: msg.uid,
            source: msg.source,
            internalDate,
          });
        }
      }

      messages.sort((a, b) => a.uid - b.uid);
      const highestUid = candidateUids[candidateUids.length - 1];

      return {
        messages,
        nextLastUid: highestUid,
        uidValidity: serverUidValidity,
        baselineReset: false,
      };
    } finally {
      lock.release();
    }
  } finally {
    await safeLogout(client);
  }
}