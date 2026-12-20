import crypto from 'crypto';
import dotenv from 'dotenv';
import express, {NextFunction, Request, Response} from 'express';
import fs from 'fs';
import path from 'path';
import {Pool} from 'pg';
import {fileURLToPath} from 'url';
import {createServer as createViteServer} from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATABASE_URL = process.env.DATABASE_URL?.trim() || '';
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const ALLOWED_HOUSES = new Set(['grifinoria', 'sonserina', 'corvinal', 'lufalufa']);
const ALLOWED_ROOMS = new Set([
  'patio',
  'salao_principal',
  'torre_feiticos',
  'biblioteca',
  'masmorras',
  'beco_diagonal',
  'sala_comunal',
  'quadribol',
]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Load Firebase projectId purely to verify public Google/Firebase ID token audience
let firebaseProjectId = '';
try {
  const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {projectId?: string};
    firebaseProjectId = parsed.projectId ?? '';
  }
} catch {
  firebaseProjectId = '';
}

// Configure PostgreSQL Pool (Neon requires TLS)
let pool: Pool | null = null;
let schemaReady = false;

function getPool(): Pool | null {
  if (!DATABASE_URL) return null;
  if (!pool) {
    const isLocal = /localhost|127\.0\.0\.1/i.test(DATABASE_URL);
    pool = new Pool({
      connectionString: DATABASE_URL,
      ssl: isLocal ? false : {rejectUnauthorized: true},
      max: 8,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
  }
  return pool;
}

async function ensureSchema(db: Pool): Promise<void> {
  if (schemaReady) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS players (
      id UUID PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT,
      display_name TEXT NOT NULL,
      house TEXT NOT NULL DEFAULT 'grifinoria',
      auth_provider TEXT NOT NULL DEFAULT 'password',
      google_sub TEXT UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS game_saves (
      player_id UUID PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
      house TEXT NOT NULL DEFAULT 'grifinoria',
      coins INTEGER NOT NULL DEFAULT 24,
      cup_points INTEGER NOT NULL DEFAULT 221,
      current_room TEXT NOT NULL DEFAULT 'patio',
      avatar JSONB NOT NULL DEFAULT '{}'::jsonb,
      inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
      placed_items JSONB NOT NULL DEFAULT '[]'::jsonb,
      completed_quests JSONB NOT NULL DEFAULT '[]'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  schemaReady = true;
}

// Scrypt password hashing helpers
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

// HMAC-SHA256 stateless Bearer token helpers
interface TokenPayload {
  sub: string;
  email: string;
  exp: number;
}

function signToken(payload: Omit<TokenPayload, 'exp'>): string {
  const full: TokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as TokenPayload;
    if (!payload.sub || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

// Cache Google's public x509 certs to verify Firebase Google Sign-In ID tokens
let cachedCerts: Record<string, string> = {};
let certsExpireAt = 0;

async function getGoogleCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpireAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Google signing certificates');
  }
  const data = (await resp.json()) as Record<string, string>;
  cachedCerts = data;
  certsExpireAt = Date.now() + 60 * 60 * 1000;
  return data;
}

async function verifyFirebaseIdToken(
  idToken: string,
): Promise<{sub: string; email: string; name?: string} | null> {
  if (!firebaseProjectId) return null;
  const segments = idToken.split('.');
  if (segments.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = segments;
  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;
    const certs = await getGoogleCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const valid = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
    if (!valid) return null;

    const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      aud?: string;
      iss?: string;
      exp?: number;
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };
    const now = Math.floor(Date.now() / 1000);
    if (claims.aud !== firebaseProjectId) return null;
    if (claims.iss !== `https://securetoken.google.com/${firebaseProjectId}`) return null;
    if (!claims.exp || claims.exp < now || !claims.sub || !claims.email) return null;
    if (claims.email_verified !== true) return null;
    return {sub: claims.sub, email: claims.email.toLowerCase(), name: claims.name};
  } catch {
    return null;
  }
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, 32);
}

function normalizeHouse(raw: unknown): string {
  if (typeof raw === 'string' && ALLOWED_HOUSES.has(raw)) return raw;
  return 'grifinoria';
}

function normalizeRoom(raw: unknown): string {
  if (typeof raw === 'string' && ALLOWED_ROOMS.has(raw)) return raw;
  return 'patio';
}

function defaultAvatar(house: string) {
  const robeMap: Record<string, string> = {
    grifinoria: '#252933',
    sonserina: '#1E2A26',
    corvinal: '#1D273B',
    lufalufa: '#282520',
  };
  return {
    skin: '#E8BC96',
    hairColor: '#3A2316',
    hairStyle: 'short',
    robeColor: robeMap[house] ?? '#252933',
    hat: 'none',
    glasses: house === 'grifinoria',
    scarf: true,
    wandColor: '#6D452C',
  };
}

function defaultPlacedItems() {
  return [
    {instanceId: 'init_bed', itemId: 'cat_bed_house', x: -1.8, z: -2.8, rot: 0},
    {instanceId: 'init_bookshelf', itemId: 'cat_bookshelf', x: 2.9, z: -2.9, rot: 0},
    {instanceId: 'init_rug', itemId: 'cat_rug_blue', x: -0.6, z: 0.9, rot: 0},
    {instanceId: 'init_table', itemId: 'cat_table_oak', x: -0.3, z: 0.8, rot: 0},
    {instanceId: 'init_chair_1', itemId: 'cat_armchair_green', x: -0.3, z: -0.6, rot: 0},
    {instanceId: 'init_chair_2', itemId: 'cat_armchair_green', x: 1.5, z: 0.8, rot: 3},
    {instanceId: 'init_chest', itemId: 'cat_chest', x: -3.2, z: 0.4, rot: 1},
    {instanceId: 'init_plant', itemId: 'cat_plant', x: -3.5, z: 1.8, rot: 0},
  ];
}

function formatSaveRow(row: Record<string, unknown>) {
  return {
    house: normalizeHouse(row.house),
    coins: typeof row.coins === 'number' ? row.coins : 24,
    cupPoints: typeof row.cup_points === 'number' ? row.cup_points : 221,
    currentRoom: normalizeRoom(row.current_room),
    avatar: row.avatar ?? defaultAvatar(normalizeHouse(row.house)),
    inventory: Array.isArray(row.inventory) ? row.inventory : [],
    placedItems: Array.isArray(row.placed_items) ? row.placed_items : defaultPlacedItems(),
    completedQuests: Array.isArray(row.completed_quests) ? row.completed_quests : [],
  };
}

interface AuthRequest extends Request {
  authPlayer?: TokenPayload;
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({error: 'Autenticação necessária.'});
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({error: 'Sessão inválida ou expirada.'});
    return;
  }
  req.authPlayer = payload;
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '200kb'}));

  app.get('/api/health', async (_req, res) => {
    const db = getPool();
    if (!db) {
      res.json({ok: true, dbConfigured: false, engine: 'neon-postgresql'});
      return;
    }
    try {
      await ensureSchema(db);
      await db.query('SELECT 1');
      res.json({ok: true, dbConfigured: true, engine: 'neon-postgresql'});
    } catch (error) {
      console.error('Database health check error:', error instanceof Error ? error.message : 'unknown');
      res.json({ok: true, dbConfigured: false, engine: 'neon-postgresql'});
    }
  });

  app.post('/api/auth/register', async (req, res) => {
    const db = getPool();
    if (!db) {
      res.status(503).json({
        error: 'Banco Neon PostgreSQL não configurado. Defina DATABASE_URL em Settings → Secrets.',
        code: 'DB_NOT_CONFIGURED',
      });
      return;
    }
    try {
      await ensureSchema(db);
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const displayName = sanitizeName(req.body?.displayName);
      const house = normalizeHouse(req.body?.house);

      if (!EMAIL_RE.test(email) || email.length > 254) {
        res.status(400).json({error: 'Informe um e-mail válido.'});
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({error: 'A senha deve ter entre 6 e 128 caracteres.'});
        return;
      }
      if (displayName.length < 2) {
        res.status(400).json({error: 'O nome precisa ter pelo menos 2 caracteres.'});
        return;
      }

      const exists = await db.query('SELECT id FROM players WHERE email = $1', [email]);
      if (exists.rowCount && exists.rowCount > 0) {
        res.status(409).json({error: 'Já existe uma conta com este e-mail.'});
        return;
      }

      const id = crypto.randomUUID();
      const pwHash = hashPassword(password);
      const initAvatar = defaultAvatar(house);
      const initInv = ['cat_candelabra', 'cat_mandrake', 'cat_armchair_red', 'cat_rug_red'];
      const initPlaced = defaultPlacedItems();

      await db.query(
        `INSERT INTO players (id, email, password_hash, display_name, house, auth_provider)
         VALUES ($1, $2, $3, $4, $5, 'password')`,
        [id, email, pwHash, displayName, house],
      );

      const saveRes = await db.query(
        `INSERT INTO game_saves (player_id, house, coins, cup_points, current_room, avatar, inventory, placed_items, completed_quests)
         VALUES ($1, $2, 24, 221, 'patio', $3::jsonb, $4::jsonb, $5::jsonb, '[]'::jsonb)
         RETURNING *`,
        [id, house, JSON.stringify(initAvatar), JSON.stringify(initInv), JSON.stringify(initPlaced)],
      );

      const token = signToken({sub: id, email});
      res.status(201).json({
        token,
        player: {id, email, displayName, house, authProvider: 'password'},
        save: formatSaveRow(saveRes.rows[0]),
      });
    } catch (error) {
      console.error('Register error:', error instanceof Error ? error.message : 'unknown');
      res.status(500).json({error: 'Erro ao criar conta no banco de dados.'});
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const db = getPool();
    if (!db) {
      res.status(503).json({
        error: 'Banco Neon PostgreSQL não configurado. Defina DATABASE_URL em Settings → Secrets.',
        code: 'DB_NOT_CONFIGURED',
      });
      return;
    }
    try {
      await ensureSchema(db);
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!EMAIL_RE.test(email) || !password) {
        res.status(400).json({error: 'Informe e-mail e senha.'});
        return;
      }

      const playerRes = await db.query(
        'SELECT id, email, password_hash, display_name, house, auth_provider FROM players WHERE email = $1',
        [email],
      );
      if (!playerRes.rowCount || playerRes.rowCount === 0) {
        res.status(401).json({error: 'E-mail ou senha incorretos.'});
        return;
      }
      const p = playerRes.rows[0];
      if (!p.password_hash || !verifyPassword(password, String(p.password_hash))) {
        res.status(401).json({error: 'E-mail ou senha incorretos.'});
        return;
      }

      const saveRes = await db.query('SELECT * FROM game_saves WHERE player_id = $1', [p.id]);
      const save = saveRes.rowCount
        ? formatSaveRow(saveRes.rows[0])
        : {
            house: normalizeHouse(p.house),
            coins: 24,
            cupPoints: 221,
            currentRoom: 'patio',
            avatar: defaultAvatar(normalizeHouse(p.house)),
            inventory: ['cat_candelabra', 'cat_mandrake'],
            placedItems: defaultPlacedItems(),
            completedQuests: [],
          };

      const token = signToken({sub: String(p.id), email: String(p.email)});
      res.json({
        token,
        player: {
          id: String(p.id),
          email: String(p.email),
          displayName: String(p.display_name),
          house: normalizeHouse(p.house),
          authProvider: String(p.auth_provider),
        },
        save,
      });
    } catch (error) {
      console.error('Login error:', error instanceof Error ? error.message : 'unknown');
      res.status(500).json({error: 'Erro ao entrar no banco de dados.'});
    }
  });

  app.post('/api/auth/google', async (req, res) => {
    const db = getPool();
    if (!db) {
      res.status(503).json({
        error: 'Banco Neon PostgreSQL não configurado. Defina DATABASE_URL em Settings → Secrets.',
        code: 'DB_NOT_CONFIGURED',
      });
      return;
    }
    try {
      await ensureSchema(db);
      const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
      const preferredHouse = normalizeHouse(req.body?.house);
      const verified = await verifyFirebaseIdToken(idToken);
      if (!verified) {
        res.status(401).json({error: 'Token Google inválido ou expirado.'});
        return;
      }

      const existing = await db.query(
        'SELECT id, email, display_name, house, auth_provider FROM players WHERE google_sub = $1 OR email = $2',
        [verified.sub, verified.email],
      );

      let playerRow: Record<string, unknown>;
      if (existing.rowCount && existing.rowCount > 0) {
        playerRow = existing.rows[0];
        await db.query(
          'UPDATE players SET google_sub = COALESCE(google_sub, $1), updated_at = NOW() WHERE id = $2',
          [verified.sub, playerRow.id],
        );
      } else {
        const id = crypto.randomUUID();
        const displayName =
          sanitizeName(verified.name) || sanitizeName(verified.email.split('@')[0]) || 'Bruxo';
        const ins = await db.query(
          `INSERT INTO players (id, email, display_name, house, auth_provider, google_sub)
           VALUES ($1, $2, $3, $4, 'google', $5)
           RETURNING id, email, display_name, house, auth_provider`,
          [id, verified.email, displayName, preferredHouse, verified.sub],
        );
        playerRow = ins.rows[0];

        await db.query(
          `INSERT INTO game_saves (player_id, house, coins, cup_points, current_room, avatar, inventory, placed_items, completed_quests)
           VALUES ($1, $2, 24, 221, 'patio', $3::jsonb, $4::jsonb, $5::jsonb, '[]'::jsonb)
           ON CONFLICT (player_id) DO NOTHING`,
          [
            id,
            preferredHouse,
            JSON.stringify(defaultAvatar(preferredHouse)),
            JSON.stringify(['cat_candelabra', 'cat_mandrake', 'cat_armchair_red', 'cat_rug_red']),
            JSON.stringify(defaultPlacedItems()),
          ],
        );
      }

      const saveRes = await db.query('SELECT * FROM game_saves WHERE player_id = $1', [
        playerRow.id,
      ]);
      const save = saveRes.rowCount
        ? formatSaveRow(saveRes.rows[0])
        : {
            house: normalizeHouse(playerRow.house),
            coins: 24,
            cupPoints: 221,
            currentRoom: 'patio',
            avatar: defaultAvatar(normalizeHouse(playerRow.house)),
            inventory: ['cat_candelabra', 'cat_mandrake'],
            placedItems: defaultPlacedItems(),
            completedQuests: [],
          };

      const token = signToken({sub: String(playerRow.id), email: String(playerRow.email)});
      res.json({
        token,
        player: {
          id: String(playerRow.id),
          email: String(playerRow.email),
          displayName: String(playerRow.display_name),
          house: normalizeHouse(playerRow.house),
          authProvider: String(playerRow.auth_provider),
        },
        save,
      });
    } catch (error) {
      console.error('Google auth error:', error instanceof Error ? error.message : 'unknown');
      res.status(500).json({error: 'Erro ao sincronizar conta Google com Neon.'});
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    const db = getPool();
    if (!db) {
      res.status(503).json({error: 'Banco não configurado.'});
      return;
    }
    try {
      await ensureSchema(db);
      const uid = req.authPlayer!.sub;
      const playerRes = await db.query(
        'SELECT id, email, display_name, house, auth_provider FROM players WHERE id = $1',
        [uid],
      );
      if (!playerRes.rowCount) {
        res.status(404).json({error: 'Jogador não encontrado.'});
        return;
      }
      const p = playerRes.rows[0];
      const saveRes = await db.query('SELECT * FROM game_saves WHERE player_id = $1', [uid]);
      res.json({
        player: {
          id: String(p.id),
          email: String(p.email),
          displayName: String(p.display_name),
          house: normalizeHouse(p.house),
          authProvider: String(p.auth_provider),
        },
        save: saveRes.rowCount ? formatSaveRow(saveRes.rows[0]) : null,
      });
    } catch (error) {
      console.error('Me error:', error instanceof Error ? error.message : 'unknown');
      res.status(500).json({error: 'Erro ao carregar sessão.'});
    }
  });

  app.put('/api/save', requireAuth, async (req: AuthRequest, res) => {
    const db = getPool();
    if (!db) {
      res.status(503).json({error: 'Banco não configurado.'});
      return;
    }
    try {
      await ensureSchema(db);
      const uid = req.authPlayer!.sub;
      const body = req.body ?? {};
      const house = normalizeHouse(body.house);
      const coins =
        typeof body.coins === 'number' && Number.isFinite(body.coins)
          ? Math.max(0, Math.min(999999, Math.floor(body.coins)))
          : 24;
      const cupPoints =
        typeof body.cupPoints === 'number' && Number.isFinite(body.cupPoints)
          ? Math.max(0, Math.min(999999, Math.floor(body.cupPoints)))
          : 221;
      const currentRoom = normalizeRoom(body.currentRoom);
      const avatar = body.avatar && typeof body.avatar === 'object' ? body.avatar : defaultAvatar(house);
      const inventory = Array.isArray(body.inventory)
        ? body.inventory.slice(0, 60).map((x: unknown) => String(x).slice(0, 64))
        : [];
      const placedItems = Array.isArray(body.placedItems) ? body.placedItems.slice(0, 40) : [];
      const completedQuests = Array.isArray(body.completedQuests)
        ? body.completedQuests.slice(0, 40).map((x: unknown) => String(x).slice(0, 64))
        : [];

      await db.query('UPDATE players SET house = $1, updated_at = NOW() WHERE id = $2', [house, uid]);
      await db.query(
        `INSERT INTO game_saves (player_id, house, coins, cup_points, current_room, avatar, inventory, placed_items, completed_quests, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, NOW())
         ON CONFLICT (player_id) DO UPDATE SET
           house = EXCLUDED.house,
           coins = EXCLUDED.coins,
           cup_points = EXCLUDED.cup_points,
           current_room = EXCLUDED.current_room,
           avatar = EXCLUDED.avatar,
           inventory = EXCLUDED.inventory,
           placed_items = EXCLUDED.placed_items,
           completed_quests = EXCLUDED.completed_quests,
           updated_at = NOW()`,
        [
          uid,
          house,
          coins,
          cupPoints,
          currentRoom,
          JSON.stringify(avatar),
          JSON.stringify(inventory),
          JSON.stringify(placedItems),
          JSON.stringify(completedQuests),
        ],
      );
      res.json({ok: true});
    } catch (error) {
      console.error('Save error:', error instanceof Error ? error.message : 'unknown');
      res.status(500).json({error: 'Erro ao salvar progresso no Neon.'});
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mundo Mágico server listening on http://localhost:${PORT}`);
  });
}

void startServer();
