const IDB_NAME = 'DynamicFormsWebSQLite';
const IDB_STORE = 'kv_store';

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: any): Promise<void> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export class PlatformSqliteDriver {
  private rows: any[] = [];
  private autoIncrement = 1;
  private storageKey = 'web_sqlite_dynamic_forms_v1';

  public async open(dbName: string): Promise<void> {
    this.storageKey = `web_sqlite_${dbName}`;

    try {
      const legacyRaw = localStorage.getItem(this.storageKey);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw);
        this.rows = parsed.rows || [];
        this.autoIncrement = parsed.autoIncrement || 1;
        await this.flush();
        localStorage.removeItem(this.storageKey);
        return;
      }
    } catch {
      // Ignore if localStorage is empty or restricted
    }

    const saved = await idbGet<{ rows: any[]; autoIncrement: number }>(this.storageKey);
    if (saved) {
      this.rows = saved.rows || [];
      this.autoIncrement = saved.autoIncrement || 1;
    }
  }

  private async flush(): Promise<void> {
    await idbSet(this.storageKey, {
      rows: this.rows,
      autoIncrement: this.autoIncrement,
    });
  }

  public async execute(
    sql: string,
    params: any[] = []
  ): Promise<{ insertId?: number; rows: any[] }> {
    const normalized = sql.trim().replace(/\s+/g, ' ').toUpperCase();

    if (
      normalized.startsWith('CREATE TABLE') ||
      normalized.startsWith('CREATE INDEX') ||
      normalized.startsWith('ALTER TABLE')
    ) {
      return { rows: [] };
    }

    if (normalized.startsWith('INSERT INTO FORM_SUBMISSIONS')) {
      const id = this.autoIncrement++;
      const hasClientUid = normalized.includes('CLIENT_UID');
      const offset = hasClientUid ? 1 : 0;

      const newRow = {
        id,
        client_uid: hasClientUid ? params[0] || '' : '',
        form_id: params[offset + 0],
        form_title: params[offset + 1],
        user_id: params[offset + 2],
        user_name: params[offset + 3],
        language_mode: params[offset + 4],
        summary_text: params[offset + 5],
        payload_json: params[offset + 6],
        sync_status: params[offset + 7],
        submitted_at: params[offset + 8],
      };
      this.rows.unshift(newRow);
      await this.flush();
      return { insertId: id, rows: [] };
    }

    if (normalized.startsWith('SELECT') && normalized.includes('FROM FORM_SUBMISSIONS')) {
      const wantsPending = normalized.includes("SYNC_STATUS = 'PENDING'");
      const wantsUser = normalized.includes('USER_ID');

      let result = wantsPending ? [...this.rows].reverse() : [...this.rows];

      if (wantsPending) {
        result = result.filter((r) => r.sync_status === 'pending');
      }
      if (wantsUser) {
        const targetUser = String(params[0] ?? '').trim().toLowerCase();
        result = result.filter(
          (r) => String(r.user_id ?? '').trim().toLowerCase() === targetUser
        );
      }

      return { rows: result };
    }

    if (normalized.startsWith('UPDATE FORM_SUBMISSIONS SET SYNC_STATUS')) {
      const hasPayload = normalized.includes('PAYLOAD_JSON');
      const targetId = Number(hasPayload ? params[1] : params[0]);
      this.rows = this.rows.map((r) =>
        Number(r.id) === targetId
          ? {
              ...r,
              sync_status: 'synced',
              ...(hasPayload ? { payload_json: params[0] } : {}),
            }
          : r
      );
      await this.flush();
      return { rows: [] };
    }

    if (normalized.startsWith('UPDATE FORM_SUBMISSIONS SET FORM_TITLE')) {
      const targetId = Number(params[4]);
      this.rows = this.rows.map((r) =>
        Number(r.id) === targetId
          ? {
              ...r,
              form_title: params[0],
              summary_text: params[1],
              payload_json: params[2],
              sync_status: 'synced',
              submitted_at: params[3],
            }
          : r
      );
      await this.flush();
      return { rows: [] };
    }

    if (normalized.startsWith('DELETE FROM FORM_SUBMISSIONS')) {
      const targetId = Number(params[0]);
      this.rows = this.rows.filter((r) => Number(r.id) !== targetId);
      await this.flush();
      return { rows: [] };
    }

    return { rows: [] };
  }
}