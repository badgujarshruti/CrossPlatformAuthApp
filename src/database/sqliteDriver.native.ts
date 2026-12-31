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
      this.fallbackRows.unshift(newRow);
      await this.flushFallback();
      return { insertId: id, rows: [] };
    }

    if (normalized.startsWith('SELECT * FROM FORM_SUBMISSIONS')) {
      if (normalized.includes('WHERE USER_ID = ?')) {
        return { rows: this.fallbackRows.filter((r) => r.user_id === params[0]) };
      }
      if (normalized.includes("WHERE SYNC_STATUS = 'PENDING'")) {
        return { rows: [...this.fallbackRows].reverse().filter((r) => r.sync_status === 'pending') };
      }
      return { rows: [...this.fallbackRows] };
    }

    if (normalized.startsWith('UPDATE FORM_SUBMISSIONS SET SYNC_STATUS')) {
      this.fallbackRows = this.fallbackRows.map((r) =>
        r.id === params[0] ? { ...r, sync_status: 'synced' } : r
      );
      await this.flushFallback();
      return { rows: [] };
    }

    if (normalized.startsWith('DELETE FROM FORM_SUBMISSIONS')) {
      this.fallbackRows = this.fallbackRows.filter((r) => r.id !== params[0]);
      await this.flushFallback();
      return { rows: [] };
    }

    return { rows: [] };
  }
}