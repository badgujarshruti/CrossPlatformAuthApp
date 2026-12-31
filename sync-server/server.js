const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 4000;
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

app.use(cors());
app.use(express.json({ limit: '50mb' }));

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

const dbPath = path.join(__dirname, 'central_forms.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Failed to open central_forms.db:', err.message);
  } else {
    console.log('Connected to central SQLite database:', dbPath);
  }
});

// Create main tables, structured step columns, submission_media, and users table
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS synced_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_uid TEXT UNIQUE,
      form_id TEXT NOT NULL,
      form_title TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      language_mode TEXT NOT NULL,
      status TEXT DEFAULT 'SUBMITTED',
      summary_text TEXT,
      step_1_data TEXT,
      step_2_data TEXT,
      step_3_data TEXT,
      step_4_data TEXT,
      step_5_data TEXT,
      step_6_data TEXT,
      media_files_summary TEXT,
      payload_json TEXT NOT NULL,
      submitted_at TEXT NOT NULL,
      synced_at TEXT
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS submission_media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submission_uid TEXT NOT NULL,
      user_id TEXT NOT NULL,
      form_id TEXT NOT NULL,
      step_number INTEGER NOT NULL,
      step_title TEXT NOT NULL,
      field_id TEXT NOT NULL,
      media_label TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_url TEXT NOT NULL,
      mime_type TEXT,
      gps_coords TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(submission_uid, media_label, file_name)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT DEFAULT 'Software Developer',
      bio TEXT DEFAULT 'Building cross-platform web and mobile experiences.',
      created_at TEXT NOT NULL
    )
  `);

  db.all(`PRAGMA table_info(synced_submissions)`, (err, cols) => {
    if (err || !Array.isArray(cols)) return;
    const colNames = new Set(cols.map((c) => c.name));
    const migrations = [
      ['client_uid', 'TEXT'],
      ['status', "TEXT DEFAULT 'SUBMITTED'"],
      ['step_1_data', 'TEXT'],
      ['step_2_data', 'TEXT'],
      ['step_3_data', 'TEXT'],
      ['step_4_data', 'TEXT'],
      ['step_5_data', 'TEXT'],
      ['step_6_data', 'TEXT'],
      ['media_files_summary', 'TEXT'],
      ['synced_at', 'TEXT'],
    ];

    for (const [col, type] of migrations) {
      if (!colNames.has(col)) {
        db.run(`ALTER TABLE synced_submissions ADD COLUMN ${col} ${type}`);
        console.log(`[Migration] Added missing column: ${col}`);
      }
    }
    db.run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_synced_client_uid ON synced_submissions(client_uid)`);
  });
});

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, key] = String(storedHash || '').split(':');
  if (!salt || !key) return false;
  const hashBuffer = crypto.scryptSync(String(password), salt, 64);
  const keyBuffer = Buffer.from(key, 'hex');
  return hashBuffer.length === keyBuffer.length && crypto.timingSafeEqual(hashBuffer, keyBuffer);
}

const sseClients = new Set();

function broadcastUpdate(eventPayload) {
  const data = `data: ${JSON.stringify(eventPayload)}\n\n`;
  for (const res of sseClients) {
    res.write(data);
  }
}

/** Extracts Base64 media files to disk and returns clean SQLite-readable metadata */
function persistStepMediaFiles(uid, userId, formId, stepMediaList, syncedAt) {
  if (!Array.isArray(stepMediaList) || stepMediaList.length === 0) return [];

  const safeFolder = uid.replace(/[^a-zA-Z0-9_-]/g, '_');
  const recordDir = path.join(uploadsDir, safeFolder);
  if (!fs.existsSync(recordDir)) {
    fs.mkdirSync(recordDir, { recursive: true });
  }

  const savedEntries = [];
  const mediaStmt = db.prepare(`
    INSERT OR REPLACE INTO submission_media
      (submission_uid, user_id, form_id, step_number, step_title, field_id, media_label, file_name, file_url, mime_type, gps_coords, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const m of stepMediaList) {
    const item = m.item || {};
    const origName = item.name || item.fileName || `${m.mediaTag}.bin`;
    const safeFileName = `${m.mediaTag}_${origName}`.replace(/[^a-zA-Z0-9._-]/g, '_');
    const dataUri = item.base64Data || item.uri || '';

    let fileUrl = item.remoteUrl || '';
    if (typeof dataUri === 'string' && dataUri.startsWith('data:')) {
      const commaIdx = dataUri.indexOf(',');
      if (commaIdx !== -1) {
        const base64Body = dataUri.slice(commaIdx + 1);
        const diskPath = path.join(recordDir, safeFileName);
        fs.writeFileSync(diskPath, Buffer.from(base64Body, 'base64'));
        fileUrl = `${PUBLIC_BASE_URL}/uploads/${safeFolder}/${safeFileName}`;
      }
    }

    const gpsText = item.geoTag
      ? `${item.geoTag.latitude}, ${item.geoTag.longitude}`
      : '';

    mediaStmt.run([
      uid,
      userId,
      formId,
      m.stepNumber || 1,
      m.stepTitle || '',
      m.fieldId || '',
      m.mediaTag || '',
      safeFileName,
      fileUrl,
      item.mimeType || item.type || '',
      gpsText,
      syncedAt,
    ]);

    savedEntries.push(`${m.mediaTag} (Step ${m.stepNumber}: ${m.stepTitle}) -> ${fileUrl || safeFileName}`);
  }

  mediaStmt.finalize();
  return savedEntries;
}

app.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    database: 'central_forms.db',
    activeListeners: sseClients.size,
    adminViewer: `${PUBLIC_BASE_URL}/admin`,
  });
});

// ==================== Shared Auth Endpoints (Web + Android) ====================

app.post('/api/auth/register', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const role = String(req.body?.role || 'Software Developer').trim();
  const bio = String(req.body?.bio || 'Building cross-platform web and mobile experiences.').trim();

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  const passwordHash = hashPassword(password);
  const createdAt = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  db.run(
    `INSERT INTO users (name, email, password_hash, role, bio, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [name, email, passwordHash, role, bio, createdAt],
    function (err) {
      if (err) {
        if (err.message.includes('UNIQUE')) {
          return res.status(409).json({ error: 'An account with this email already exists. Please log in instead.' });
        }
        return res.status(500).json({ error: err.message });
      }
      res.status(201).json({
        user: {
          id: String(this.lastID),
          name,
          email,
          role,
          bio,
          createdAt,
        },
      });
    }
  );
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  db.get(`SELECT * FROM users WHERE LOWER(TRIM(email)) = ?`, [email], (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    res.json({
      user: {
        id: String(user.id),
        name: user.name,
        email: user.email,
        role: user.role || 'Software Developer',
        bio: user.bio || 'Building cross-platform web and mobile experiences.',
        createdAt: user.created_at,
      },
    });
  });
});

app.put('/api/auth/profile', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const name = String(req.body?.name || '').trim();
  const role = String(req.body?.role || 'Member').trim();
  const bio = String(req.body?.bio || '').trim();

  if (!email || !name) {
    return res.status(400).json({ error: 'Email and name are required.' });
  }

  db.run(
    `UPDATE users SET name = ?, role = ?, bio = ? WHERE LOWER(TRIM(email)) = ?`,
    [name, role, bio, email],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ updated: this.changes });
    }
  );
});

// ==================== Admin Viewer & Submissions Sync ====================

// Clean HTML Admin Viewer for Submissions & Uploaded Media
app.get('/admin', (_req, res) => {
  db.all(`SELECT * FROM synced_submissions ORDER BY id DESC`, [], (err, submissions) => {
    if (err) return res.status(500).send(`<pre>${err.message}</pre>`);

    db.all(`SELECT * FROM submission_media ORDER BY id DESC`, [], (mediaErr, mediaRows) => {
      if (mediaErr) return res.status(500).send(`<pre>${mediaErr.message}</pre>`);

      const mediaByUid = {};
      for (const m of mediaRows || []) {
        if (!mediaByUid[m.submission_uid]) mediaByUid[m.submission_uid] = [];
        mediaByUid[m.submission_uid].push(m);
      }

      const escapeHtml = (str) =>
        String(str ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

      const renderMediaPreview = (m) => {
        if (!m.file_url) {
          return `<div class="media-card missing"><strong>${escapeHtml(m.media_label)}</strong><br/><span>${escapeHtml(m.file_name)}</span><br/><small>No file URL uploaded yet</small></div>`;
        }
        const mime = (m.mime_type || '').toLowerCase();
        const url = escapeHtml(m.file_url);
        const name = escapeHtml(m.file_name);
        const label = escapeHtml(m.media_label);
        const gps = m.gps_coords ? `<small>GPS: ${escapeHtml(m.gps_coords)}</small>` : '';

        if (mime.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp)$/i.test(m.file_name)) {
          return `<div class="media-card"><strong>${label}</strong><a href="${url}" target="_blank"><img src="${url}" alt="${name}" /></a><small>${name}</small>${gps}</div>`;
        }
        if (mime.startsWith('video/') || /\.(mp4|mov|webm)$/i.test(m.file_name)) {
          return `<div class="media-card"><strong>${label}</strong><video controls src="${url}"></video><small><a href="${url}" target="_blank">${name}</a></small>${gps}</div>`;
        }
        if (mime.startsWith('audio/') || /\.(mp3|m4a|wav|aac|ogg)$/i.test(m.file_name)) {
          return `<div class="media-card"><strong>${label}</strong><audio controls src="${url}"></audio><small><a href="${url}" target="_blank">${name}</a></small>${gps}</div>`;
        }
        return `<div class="media-card"><strong>${label}</strong><a class="doc-link" href="${url}" target="_blank">Open ${name} →</a>${gps}</div>`;
      };

      const cardsHtml = (submissions || []).map((sub) => {
        let fields = {};
        try {
          const parsed = JSON.parse(sub.payload_json || '{}');
          fields = parsed.fields || parsed;
        } catch {
          fields = {};
        }

        const fieldRows = Object.entries(fields)
          .filter(([k]) => k !== 'stepMedia' && k !== 'steps')
          .map(([k, v]) => {
            const valStr = typeof v === 'object' ? JSON.stringify(v) : String(v);
            return `<tr><td class="k">${escapeHtml(k)}</td><td class="v">${escapeHtml(valStr)}</td></tr>`;
          })
          .join('');

        const mediaItems = mediaByUid[sub.client_uid] || [];
        const mediaHtml = mediaItems.length
          ? `<div class="media-grid">${mediaItems.map(renderMediaPreview).join('')}</div>`
          : `<p class="muted">No media attached.</p>`;

        const isDraft = (sub.status || '').includes('DRAFT') || (sub.form_title || '').includes('(Draft)') || (sub.form_title || '').includes('(Live)');
        const badgeClass = isDraft ? 'badge draft' : 'badge submitted';

        return `
          <details class="card">
            <summary>
              <div>
                <strong>${escapeHtml(sub.form_title)}</strong>
                <div class="meta">${escapeHtml(sub.user_name)} (${escapeHtml(sub.user_id)}) • ${escapeHtml(sub.submitted_at)}</div>
              </div>
              <span class="${badgeClass}">${escapeHtml(sub.status || 'SUBMITTED')} • ${mediaItems.length} media</span>
            </summary>
            <div class="card-body">
              <h3>Entered Fields</h3>
              ${fieldRows ? `<table>${fieldRows}</table>` : `<p class="muted">No field entries.</p>`}
              <h3>Uploaded Media</h3>
              ${mediaHtml}
            </div>
          </details>
        `;
      }).join('');

      res.send(`
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <title>TaskFlow Admin Viewer</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; padding: 24px; }
            .wrap { max-width: 980px; margin: 0 auto; }
            h1 { margin: 0 0 6px; font-size: 24px; }
            .sub { color: #94a3b8; margin-bottom: 20px; font-size: 14px; }
            .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; margin-bottom: 14px; overflow: hidden; }
            summary { padding: 16px; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 12px; list-style: none; }
            summary::-webkit-details-marker { display: none; }
            .meta { color: #94a3b8; font-size: 12.5px; margin-top: 4px; }
            .badge { font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
            .badge.submitted { background: #14532d; color: #86efac; }
            .badge.draft { background: #78350f; color: #fde68a; }
            .card-body { padding: 0 16px 18px; border-top: 1px solid #334155; }
            h3 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; margin: 16px 0 8px; }
            table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
            td { padding: 8px 10px; border-bottom: 1px solid #334155; vertical-align: top; }
            td.k { width: 32%; color: #93c5fd; font-weight: 600; word-break: break-word; }
            td.v { color: #f8fafc; word-break: break-word; }
            .media-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
            .media-card { background: #0f172a; border: 1px solid #334155; border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; }
            .media-card.missing { border-color: #78350f; color: #fde68a; }
            .media-card img, .media-card video { width: 100%; max-height: 180px; object-fit: cover; border-radius: 6px; background: #000; }
            .media-card audio { width: 100%; }
            .doc-link { color: #60a5fa; text-decoration: none; font-weight: 600; padding: 8px 0; }
            small { color: #94a3b8; font-size: 11px; word-break: break-all; }
            .muted { color: #94a3b8; font-size: 13px; }
          </style>
        </head>
        <body>
          <div class="wrap">
            <h1>TaskFlow Admin Viewer</h1>
            <div class="sub">${(submissions || []).length} submission(s) • ${(mediaRows || []).length} media record(s)</div>
            ${cardsHtml || '<p class="muted">No submissions synced yet.</p>'}
          </div>
        </body>
        </html>
      `);
    });
  });
});

app.get('/api/submissions/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify({ type: 'CONNECTED', ts: new Date().toISOString() })}\n\n`);
  sseClients.add(res);

  req.on('close', () => {
    sseClients.delete(res);
  });
});

app.post('/api/submissions/sync', (req, res) => {
  const records = Array.isArray(req.body?.records) ? req.body.records : [];
  if (records.length === 0) {
    return res.json({ synced: 0 });
  }

  const syncedAt = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO synced_submissions
      (client_uid, form_id, form_title, user_id, user_name, language_mode, status, summary_text,
       step_1_data, step_2_data, step_3_data, step_4_data, step_5_data, step_6_data,
       media_files_summary, payload_json, submitted_at, synced_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(client_uid) DO UPDATE SET
      form_id = excluded.form_id,
      form_title = excluded.form_title,
      user_id = excluded.user_id,
      user_name = excluded.user_name,
      language_mode = excluded.language_mode,
      status = excluded.status,
      summary_text = excluded.summary_text,
      step_1_data = excluded.step_1_data,
      step_2_data = excluded.step_2_data,
      step_3_data = excluded.step_3_data,
      step_4_data = excluded.step_4_data,
      step_5_data = excluded.step_5_data,
      step_6_data = excluded.step_6_data,
      media_files_summary = excluded.media_files_summary,
      payload_json = excluded.payload_json,
      submitted_at = excluded.submitted_at,
      synced_at = excluded.synced_at
    WHERE NOT (synced_submissions.status = 'SUBMITTED' AND excluded.status IN ('DRAFT', 'LIVE_DRAFT'))
  `);

  db.serialize(() => {
    for (const r of records) {
      const uid = r.clientUid || `${r.userId}_${r.formId}_${r.submittedAt}`;
      let parsedPayload = {};
      try {
        parsedPayload = JSON.parse(r.payloadJson || '{}');
      } catch {
        parsedPayload = {};
      }

      const stepsObj = parsedPayload.steps || {};
      const stepKeys = Object.keys(stepsObj);
      const getStepJson = (idx) => (stepKeys[idx] ? JSON.stringify(stepsObj[stepKeys[idx]]) : null);

      const savedMedia = persistStepMediaFiles(
        uid,
        r.userId,
        r.formId,
        parsedPayload.stepMedia || [],
        syncedAt
      );

      stmt.run([
        uid,
        r.formId,
        r.formTitle,
        r.userId,
        r.userName,
        r.languageMode || 'en',
        parsedPayload.status || 'SUBMITTED',
        r.summaryText || '',
        getStepJson(0),
        getStepJson(1),
        getStepJson(2),
        getStepJson(3),
        getStepJson(4),
        getStepJson(5),
        savedMedia.join(' | '),
        r.payloadJson,
        r.submittedAt,
        syncedAt,
      ]);
    }

    stmt.finalize((err) => {
      if (err) {
        console.error('[Sync Upsert Error]', err.message);
        return res.status(500).json({ error: err.message });
      }
      console.log(`[Realtime SQLite] Saved ${records.length} structured record(s) at ${syncedAt}`);
      broadcastUpdate({ type: 'DB_UPDATED', count: records.length, syncedAt });
      res.json({ synced: records.length, syncedAt });
    });
  });
});

app.get('/api/submissions', (req, res) => {
  const userId = req.query.userId;
  const sql = userId
    ? `SELECT * FROM synced_submissions WHERE user_id = ? ORDER BY id DESC`
    : `SELECT * FROM synced_submissions ORDER BY id DESC`;
  const params = userId ? [userId] : [];

  db.all(sql, params, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({ rows });
  });
});

// Delete a single draft or submission permanently
app.delete('/api/submissions', (req, res) => {
  const { userId, clientUid, submittedAt, formTitle } = req.body || {};
  if (!userId) {
    return res.status(400).json({ error: 'userId is required' });
  }

  const sql = `
    DELETE FROM synced_submissions
    WHERE LOWER(TRIM(user_id)) = LOWER(TRIM(?))
      AND (
        (? != '' AND TRIM(client_uid) = TRIM(?))
        OR (? != '' AND TRIM(submitted_at) = TRIM(?))
        OR (? != '' AND ? != '' AND TRIM(form_title) = TRIM(?) AND SUBSTR(TRIM(submitted_at), 1, 19) = SUBSTR(TRIM(?), 1, 19))
      )
  `;
  const params = [
    userId,
    clientUid || '',
    clientUid || '',
    submittedAt || '',
    submittedAt || '',
    formTitle || '',
    submittedAt || '',
    formTitle || '',
    submittedAt || '',
  ];

  db.run(sql, params, function (err) {
    if (err) {
      console.error('[Sync Delete Error]', err.message);
      return res.status(500).json({ error: err.message });
    }
    if (clientUid) {
      db.run(`DELETE FROM submission_media WHERE submission_uid = ?`, [clientUid]);
    }
    console.log(`[Realtime SQLite] Deleted ${this.changes} record(s) for ${userId}`);
    broadcastUpdate({ type: 'DB_UPDATED', deleted: this.changes });
    res.json({ deleted: this.changes });
  });
});

// Atomically delete ALL drafts for a user in a single SQLite statement + clean orphaned media
app.delete('/api/submissions/drafts', (req, res) => {
  const { userId } = req.body || {};
  if (!userId) {
    return res.status(400).json({ error: 'userId is required' });
  }

  const sql = `
    DELETE FROM synced_submissions
    WHERE LOWER(TRIM(user_id)) = LOWER(TRIM(?))
      AND (
        status IN ('DRAFT', 'LIVE_DRAFT')
        OR form_title LIKE '%(Draft)%'
        OR form_title LIKE '%(Live)%'
        OR summary_text LIKE '[DRAFT]%'
        OR summary_text LIKE '[LIVE]%'
      )
  `;

  db.run(sql, [userId], function (err) {
    if (err) {
      console.error('[Bulk Draft Delete Error]', err.message);
      return res.status(500).json({ error: err.message });
    }
    db.run(
      `DELETE FROM submission_media WHERE submission_uid NOT IN (SELECT client_uid FROM synced_submissions WHERE client_uid IS NOT NULL)`
    );
    console.log(`[Realtime SQLite] Cleared ${this.changes} draft(s) for ${userId}`);
    broadcastUpdate({ type: 'DB_UPDATED', deleted: this.changes });
    res.json({ deleted: this.changes });
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Real-time SQLite Sync Server running on port ${PORT}`);
  console.log(`Public / Admin Viewer URL: ${PUBLIC_BASE_URL}/admin`);
});