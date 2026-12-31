import SQLite from 'react-native-sqlite-storage';
import AsyncStorage from '@react-native-async-storage/async-storage';

SQLite.enablePromise(false);

export class PlatformSqliteDriver {
  private db: any = null;
  private useFallback = false;
  private fallbackRows: any[] = [];
  private autoIncrement = 1;
  private storageKey = 'native_sqlite_fallback_v1';

  public open(dbName: string): Promise<void> {
    if (this.db || this.useFallback) return Promise.resolve();
    this.storageKey = `native_sqlite_${dbName}`;

    return new Promise((resolve) => {
      try {
        if (!SQLite || typeof SQLite.openDatabase !== 'function') {
          this.initFallback().then(resolve);
          return;
        }

        const instance = SQLite.openDatabase(
          { name: dbName, location: 'default' },
          () => {
            this.db = instance;
            resolve();
          },
          () => {
            this.initFallback().then(resolve);
          }
        );

        if (!instance) {
          this.initFallback().then(resolve);
        }
      } catch {
        this.initFallback().then(resolve);
      }
    });
  }

  private async initFallback(): Promise<void> {
    this.useFallback = true;
    const raw = await AsyncStorage.getItem(this.storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      this.fallbackRows = parsed.rows || [];
      this.autoIncrement = parsed.autoIncrement || 1;
    }
  }

  private async flushFallback(): Promise<void> {
    await AsyncStorage.setItem(
      this.storageKey,
      JSON.stringify({ rows: this.fallbackRows, autoIncrement: this.autoIncrement })
    );
  }

  public async execute(
    sql: string,
    params: any[] = []
  ): Promise<{ insertId?: number; rows: any[] }> {
    if (this.useFallback || !this.db) {
      return this.executeFallback(sql, params);
    }

    return new Promise((resolve, reject) => {
      this.db.transaction(
        (tx: any) => {
          tx.executeSql(
            sql,
            params,
            (_: any, result: any) => {
              const rows: any[] = [];
              if (result && result.rows) {
                for (let i = 0; i < result.rows.length; i++) {
                  rows.push(result.rows.item(i));
                }
              }
              resolve({ insertId: result?.insertId, rows });
            },
            (_: any, error: any) => {
              reject(error);
              return false;
            }
          );
        },
        (txError: any) => reject(txError)
      );
    });
  }

  private async executeFallback(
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
      this.fallbackRows.unshift(newRow);
      await this.flushFallback();
      return { insertId: id, rows: [] };
    }

    if (normalized.startsWith('SELECT') && normalized.includes('FROM FORM_SUBMISSIONS')) {
      const wantsPending = normalized.includes("SYNC_STATUS = 'PENDING'");
      const wantsUser = normalized.includes('USER_ID');

      let result = wantsPending ? [...this.fallbackRows].reverse() : [...this.fallbackRows];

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
      this.fallbackRows = this.fallbackRows.map((r) =>
        Number(r.id) === targetId
          ? {
              ...r,
              sync_status: 'synced',
              ...(hasPayload ? { payload_json: params[0] } : {}),
            }
          : r
      );
      await this.flushFallback();
      return { rows: [] };
    }

    if (normalized.startsWith('UPDATE FORM_SUBMISSIONS SET FORM_TITLE')) {
      const targetId = Number(params[4]);
      this.fallbackRows = this.fallbackRows.map((r) =>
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
      await this.flushFallback();
      return { rows: [] };
    }

    if (normalized.startsWith('DELETE FROM FORM_SUBMISSIONS')) {
      const targetId = Number(params[0]);
      this.fallbackRows = this.fallbackRows.filter((r) => Number(r.id) !== targetId);
      await this.flushFallback();
      return { rows: [] };
    }

    return { rows: [] };
  }
}