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

    // Migrate any existing data from localStorage into IndexedDB and clear localStorage quota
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
    const normalized = sql.trim().toUpperCase();

    if (normalized.startsWith('CREATE TABLE') || normalized.startsWith('CREATE INDEX')) {
      return { rows: [] };
    }

    if (normalized.startsWith('INSERT INTO FORM_SUBMISSIONS')) {
      const id = this.autoIncrement++;
      const newRow = {
        id,
        form_id: params[0],
        form_title: params[1],
        user_id: params[2],
        user_name: params[3],
        language_mode: params[4],
        summary_text: params[5],
        payload_json: params[6],
        sync_status: params[7],
        submitted_at: params[8],
      };
      this.rows.unshift(newRow);
      await this.flush();
      return { insertId: id, rows: [] };
    }

    if (normalized.startsWith('SELECT * FROM FORM_SUBMISSIONS')) {
      if (normalized.includes('WHERE USER_ID = ?')) {
        return { rows: this.rows.filter((r) => r.user_id === params[0]) };
      }
      if (normalized.includes("WHERE SYNC_STATUS = 'PENDING'")) {
        return { rows: [...this.rows].reverse().filter((r) => r.sync_status === 'pending') };
      }
      return { rows: [...this.rows] };
    }

    if (normalized.startsWith('UPDATE FORM_SUBMISSIONS SET SYNC_STATUS')) {
      const targetId = Number(params[0]);
      this.rows = this.rows.map((r) =>
        Number(r.id) === targetId ? { ...r, sync_status: 'synced' } : r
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