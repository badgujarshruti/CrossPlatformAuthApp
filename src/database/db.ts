import { PlatformSqliteDriver } from './sqliteDriver';

export type SyncStatus = 'pending' | 'synced';

export interface FormSubmissionRecord {
  id: number;
  clientUid?: string;
  formId: string;
  formTitle: string;
  userId: string;
  userName: string;
  languageMode: string;
  summaryText: string;
  payloadJson: string;
  syncStatus: SyncStatus;
  submittedAt: string;
}

const SYNC_API_URL = 'https://taskflow-sync-server.onrender.com/api/submissions';

const FORM_COLUMNS =
  'id, client_uid, form_id, form_title, user_id, user_name, language_mode, summary_text, payload_json, sync_status, submitted_at';

function isDraftRow(item: { formTitle: string; summaryText: string; payloadJson: string }): boolean {
  return (
    item.formTitle.includes('(Draft)') ||
    item.formTitle.includes('(Live)') ||
    item.summaryText.startsWith('[DRAFT]') ||
    item.summaryText.startsWith('[LIVE]') ||
    item.payloadJson.includes('"status":"DRAFT"') ||
    item.payloadJson.includes('"status":"LIVE_DRAFT"')
  );
}

function stripSyncedPayloadMedia(payloadJson: string): string {
  try {
    const parsed = JSON.parse(payloadJson);

    const cleanValue = (val: any): any => {
      if (Array.isArray(val)) return val.map(cleanValue);
      if (val && typeof val === 'object') {
        const copy: Record<string, any> = { ...val };
        if (typeof copy.base64 === 'string' && copy.base64.length > 0) {
          delete copy.base64;
        }
        if (typeof copy.dataUrl === 'string' && copy.dataUrl.startsWith('data:')) {
          delete copy.dataUrl;
        }
        if (typeof copy.uri === 'string' && copy.uri.startsWith('data:') && copy.url) {
          copy.uri = copy.url;
        }
        for (const k of Object.keys(copy)) {
          copy[k] = cleanValue(copy[k]);
        }
        return copy;
      }
      return val;
    };

    return JSON.stringify(cleanValue(parsed));
  } catch {
    return payloadJson;
  }
}

class DatabaseService {
  private driver = new PlatformSqliteDriver();
  private initialized = false;
  private recentlyDeletedKeys = new Set<string>();
  private lastActiveUserId = '';
  private onlineListenerRegistered = false;

  public async init(): Promise<void> {
    if (this.initialized) return;

    await this.driver.open('dynamic_forms_app.db');

    await this.driver.execute(`
      CREATE TABLE IF NOT EXISTS form_submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_uid TEXT,
        form_id TEXT NOT NULL,
        form_title TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        language_mode TEXT NOT NULL,
        summary_text TEXT,
        payload_json TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'pending',
        submitted_at TEXT NOT NULL
      );
    `);

    // Ensure older cached web/mobile DBs have the client_uid column
    try {
      await this.driver.execute(`ALTER TABLE form_submissions ADD COLUMN client_uid TEXT;`);
    } catch {
      // Column already exists
    }

    await this.driver.execute(`
      CREATE INDEX IF NOT EXISTS idx_submissions_user_form
      ON form_submissions (user_id, form_id);
    `);

    this.registerBrowserOnlineListener();
    this.initialized = true;
  }

  private registerBrowserOnlineListener(): void {
    if (this.onlineListenerRegistered) return;
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('online', () => {
        if (this.lastActiveUserId) {
          this.syncWithServer(this.lastActiveUserId).catch(() => {});
        }
      });
      this.onlineListenerRegistered = true;
    }
  }

  public async insertSubmission(
    record: Omit<FormSubmissionRecord, 'id' | 'syncStatus'> & { syncStatus?: SyncStatus }
  ): Promise<number> {
    await this.init();
    this.lastActiveUserId = record.userId;
    const status: SyncStatus = record.syncStatus || 'pending';
    const finalPayload =
      status === 'synced' ? stripSyncedPayloadMedia(record.payloadJson) : record.payloadJson;

    const result = await this.driver.execute(
      `INSERT INTO form_submissions 
       (client_uid, form_id, form_title, user_id, user_name, language_mode, summary_text, payload_json, sync_status, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.clientUid || '',
        record.formId,
        record.formTitle,
        record.userId,
        record.userName,
        record.languageMode,
        record.summaryText,
        finalPayload,
        status,
        record.submittedAt,
      ]
    );

    return result.insertId ?? 1;
  }

  public async pushRealtimeRecord(record: {
    clientUid: string;
    formId: string;
    formTitle: string;
    userId: string;
    userName: string;
    languageMode: string;
    summaryText: string;
    payloadJson: string;
    submittedAt: string;
  }): Promise<boolean> {
    this.lastActiveUserId = record.userId;
    try {
      const res = await fetch(`${SYNC_API_URL}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records: [record] }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  public subscribeToRealtimeUpdates(userId: string, onUpdate: () => void): () => void {
    this.lastActiveUserId = userId;
    const EventSourceCtor = (globalThis as any).EventSource;
    if (EventSourceCtor) {
      const es = new EventSourceCtor(`${SYNC_API_URL}/stream`);
      es.onmessage = async (event: any) => {
        try {
          const data = JSON.parse(event.data);
          if (data?.type === 'DB_UPDATED') {
            await this.syncWithServer(userId);
            onUpdate();
          }
        } catch {
          // Ignore malformed keep-alive frames
        }
      };
      return () => es.close();
    }

    const timer = setInterval(async () => {
      await this.syncWithServer(userId);
      onUpdate();
    }, 3000);
    return () => clearInterval(timer);
  }

  public async getAllSubmissions(): Promise<FormSubmissionRecord[]> {
    await this.init();
    const result = await this.driver.execute(
      `SELECT ${FORM_COLUMNS} FROM form_submissions ORDER BY id DESC`
    );
    return this.mapRows(result.rows);
  }

  public async getSubmissionsByUser(userId: string): Promise<FormSubmissionRecord[]> {
    await this.init();
    this.lastActiveUserId = userId;
    const result = await this.driver.execute(
      `SELECT ${FORM_COLUMNS} FROM form_submissions WHERE LOWER(TRIM(user_id)) = LOWER(TRIM(?)) ORDER BY id DESC`,
      [userId]
    );
    return this.mapRows(result.rows);
  }

  public async getPendingSyncRecords(userId?: string): Promise<FormSubmissionRecord[]> {
    await this.init();
    if (userId) {
      const result = await this.driver.execute(
        `SELECT ${FORM_COLUMNS} FROM form_submissions WHERE sync_status = 'pending' AND LOWER(TRIM(user_id)) = LOWER(TRIM(?)) ORDER BY id ASC`,
        [userId]
      );
      return this.mapRows(result.rows);
    }
    const result = await this.driver.execute(
      `SELECT ${FORM_COLUMNS} FROM form_submissions WHERE sync_status = 'pending' ORDER BY id ASC`
    );
    return this.mapRows(result.rows);
  }

  public async markAsSynced(id: number, compactPayloadJson?: string): Promise<void> {
    await this.init();
    if (compactPayloadJson) {
      await this.driver.execute(
        `UPDATE form_submissions SET sync_status = 'synced', payload_json = ? WHERE id = ?`,
        [compactPayloadJson, id]
      );
    } else {
      await this.driver.execute(
        `UPDATE form_submissions SET sync_status = 'synced' WHERE id = ?`,
        [id]
      );
    }
  }

  public async deleteSubmission(record: FormSubmissionRecord): Promise<void> {
    await this.init();
    const isDraft = isDraftRow(record);
    const key = `${record.formId}_${record.submittedAt}`;
    this.recentlyDeletedKeys.add(key);

    if (isDraft) {
      const targetSummary = record.summaryText.replace(/^\[(LIVE|DRAFT)\]\s*/i, '');
      const existing = await this.getSubmissionsByUser(record.userId);
      const matchingDrafts = existing.filter((item) => {
        if (!isDraftRow(item)) return false;
        const itemSummary = item.summaryText.replace(/^\[(LIVE|DRAFT)\]\s*/i, '');
        return item.id === record.id || (item.formId === record.formId && itemSummary === targetSummary);
      });

      for (const d of matchingDrafts) {
        this.recentlyDeletedKeys.add(`${d.formId}_${d.submittedAt}`);
        await this.driver.execute(`DELETE FROM form_submissions WHERE id = ?`, [d.id]);
      }
    } else {
      await this.driver.execute(`DELETE FROM form_submissions WHERE id = ?`, [record.id]);
    }

    try {
      await fetch(`${SYNC_API_URL}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: record.userId,
          clientUid: record.clientUid || '',
          formId: record.formId,
          formTitle: record.formTitle,
          submittedAt: record.submittedAt,
        }),
      });
    } catch {
      // Offline mode: already removed from local DB
    }
  }

  public async deleteAllDrafts(userId: string): Promise<void> {
    await this.init();
    const existing = await this.getSubmissionsByUser(userId);
    for (const item of existing) {
      if (isDraftRow(item)) {
        this.recentlyDeletedKeys.add(`${item.formId}_${item.submittedAt}`);
        await this.driver.execute(`DELETE FROM form_submissions WHERE id = ?`, [item.id]);
      }
    }

    try {
      await fetch(`${SYNC_API_URL}/drafts`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
    } catch {
      // Offline mode: already removed from local DB
    }
  }

  public async syncWithServer(userId: string): Promise<void> {
    await this.init();
    this.lastActiveUserId = userId;
    try {
      // 1. Push only this user's pending records
      const pending = await this.getPendingSyncRecords(userId);
      if (pending.length > 0) {
        const payload = pending.map((r) => ({
          clientUid: r.clientUid || `${r.userId}_${r.submittedAt}_${r.id}`,
          formId: r.formId,
          formTitle: r.formTitle,
          userId: r.userId,
          userName: r.userName,
          languageMode: r.languageMode,
          summaryText: r.summaryText,
          payloadJson: r.payloadJson,
          submittedAt: r.submittedAt,
        }));

        const pushRes = await fetch(`${SYNC_API_URL}/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ records: payload }),
        });

        if (pushRes.ok) {
          for (const item of pending) {
            const compactPayload = stripSyncedPayloadMedia(item.payloadJson);
            await this.markAsSynced(item.id, compactPayload);
          }
        }
      }

      // 2. Pull only this user's records from central SQLite
      const pullRes = await fetch(`${SYNC_API_URL}?userId=${encodeURIComponent(userId)}`);
      if (pullRes.ok) {
        const { rows } = await pullRes.json();
        const localExisting = await this.getSubmissionsByUser(userId);
        const localByUid = new Map<string, FormSubmissionRecord>();
        const localTimestamps = new Set<string>();

        for (const r of localExisting) {
          if (r.clientUid) localByUid.set(r.clientUid, r);
          localTimestamps.add(`${r.formId}_${r.submittedAt}`);
        }

        for (const remote of rows || []) {
          const key = `${remote.form_id}_${remote.submitted_at}`;
          if (this.recentlyDeletedKeys.has(key)) continue;

          const existingByUid = remote.client_uid ? localByUid.get(remote.client_uid) : undefined;
          const compactPayload = stripSyncedPayloadMedia(remote.payload_json || '{}');

          if (existingByUid) {
            await this.driver.execute(
              `UPDATE form_submissions
               SET form_title = ?, summary_text = ?, payload_json = ?, sync_status = 'synced', submitted_at = ?
               WHERE id = ?`,
              [
                remote.form_title,
                remote.summary_text || '',
                compactPayload,
                remote.submitted_at,
                existingByUid.id,
              ]
            );
          } else if (!localTimestamps.has(key)) {
            await this.insertSubmission({
              clientUid: remote.client_uid,
              formId: remote.form_id,
              formTitle: remote.form_title,
              userId: remote.user_id,
              userName: remote.user_name,
              languageMode: remote.language_mode,
              summaryText: remote.summary_text || '',
              payloadJson: compactPayload,
              syncStatus: 'synced',
              submittedAt: remote.submitted_at,
            });
          }
        }
      }
    } catch (err) {
      console.warn('[DB Sync] Offline mode:', err);
    }
  }

  private mapRows(rows: any[]): FormSubmissionRecord[] {
    return rows.map((row) => ({
      id: row.id,
      clientUid: row.client_uid,
      formId: row.form_id,
      formTitle: row.form_title,
      userId: row.user_id,
      userName: row.user_name,
      languageMode: row.language_mode,
      summaryText: row.summary_text || '',
      payloadJson: row.payload_json,
      syncStatus: (row.sync_status as SyncStatus) || 'pending',
      submittedAt: row.submitted_at,
    }));
  }
}

export const dbService = new DatabaseService();