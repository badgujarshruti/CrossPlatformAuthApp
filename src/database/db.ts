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

const SYNC_API_URL = 'http://localhost:4000/api/submissions';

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

class DatabaseService {
  private driver = new PlatformSqliteDriver();
  private initialized = false;
  // Prevents in-flight sync pulls from re-inserting records the user just deleted
  private recentlyDeletedKeys = new Set<string>();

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

    await this.driver.execute(`
      CREATE INDEX IF NOT EXISTS idx_submissions_user_form
      ON form_submissions (user_id, form_id);
    `);

    this.initialized = true;
  }

  public async insertSubmission(
    record: Omit<FormSubmissionRecord, 'id' | 'syncStatus'> & { syncStatus?: SyncStatus }
  ): Promise<number> {
    await this.init();
    const status: SyncStatus = record.syncStatus || 'pending';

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
        record.payloadJson,
        status,
        record.submittedAt,
      ]
    );

    return result.insertId ?? 1;
  }

  /** Pushes a single live session/draft/submission directly to central SQLite in real time */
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

  /** Subscribes to live SQLite changes via Server-Sent Events (SSE) with automatic fallback */
  public subscribeToRealtimeUpdates(userId: string, onUpdate: () => void): () => void {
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
      `SELECT * FROM form_submissions ORDER BY id DESC`
    );
    return this.mapRows(result.rows);
  }

  public async getSubmissionsByUser(userId: string): Promise<FormSubmissionRecord[]> {
    await this.init();
    const result = await this.driver.execute(
      `SELECT * FROM form_submissions WHERE user_id = ? ORDER BY id DESC`,
      [userId]
    );
    return this.mapRows(result.rows);
  }

  public async getPendingSyncRecords(): Promise<FormSubmissionRecord[]> {
    await this.init();
    const result = await this.driver.execute(
      `SELECT * FROM form_submissions WHERE sync_status = 'pending' ORDER BY id ASC`
    );
    return this.mapRows(result.rows);
  }

  public async markAsSynced(id: number): Promise<void> {
    await this.init();
    await this.driver.execute(
      `UPDATE form_submissions SET sync_status = 'synced' WHERE id = ?`,
      [id]
    );
  }

  /** Deletes a specific submission (and all duplicate Live snapshots if it is a draft) */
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

  /** Atomically deletes all drafts locally and on central SQLite */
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
    try {
      const pending = await this.getPendingSyncRecords();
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
            await this.markAsSynced(item.id);
          }
        }
      }

      const pullRes = await fetch(`${SYNC_API_URL}?userId=${encodeURIComponent(userId)}`);
      if (pullRes.ok) {
        const { rows } = await pullRes.json();
        const localExisting = await this.getSubmissionsByUser(userId);
        const localTimestamps = new Set(localExisting.map((r) => `${r.formId}_${r.submittedAt}`));

        for (const remote of rows || []) {
          const key = `${remote.form_id}_${remote.submitted_at}`;
          if (!localTimestamps.has(key) && !this.recentlyDeletedKeys.has(key)) {
            await this.insertSubmission({
              clientUid: remote.client_uid,
              formId: remote.form_id,
              formTitle: remote.form_title,
              userId: remote.user_id,
              userName: remote.user_name,
              languageMode: remote.language_mode,
              summaryText: remote.summary_text || '',
              payloadJson: remote.payload_json,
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