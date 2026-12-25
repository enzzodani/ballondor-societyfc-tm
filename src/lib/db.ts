import { createClient, type Client } from "@libsql/client";
import fs from "fs";
import path from "path";
import type { Category, Edition, EditionStatus, PlayerSnapshot } from "./types";

let clientInstance: Client | null = null;
let initPromise: Promise<void> | null = null;

export function getDb(): Client {
  if (!clientInstance) {
    const url = process.env.TURSO_DATABASE_URL || "file:./data/ballon.db";
    if (url.startsWith("file:")) {
      const dataDir = path.join(process.cwd(), "data");
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
    }
    clientInstance = createClient({
      url,
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    });
  }
  return clientInstance;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS editions (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    group_name TEXT NOT NULL DEFAULT 'SocietyFC',
    season_id TEXT NOT NULL,
    season_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'voting_open',
    voting_ends_at TEXT NOT NULL,
    min_games_to_be_voted INTEGER NOT NULL DEFAULT 10,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    edition_id TEXT NOT NULL REFERENCES editions(id) ON DELETE CASCADE,
    slug TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'ranked',
    max_picks INTEGER NOT NULL DEFAULT 3,
    points_config TEXT NOT NULL DEFAULT '[5,3,1]',
    stat_metric TEXT,
    use_all_players INTEGER NOT NULL DEFAULT 1,
    allow_self_vote INTEGER NOT NULL DEFAULT 0,
    display_order INTEGER NOT NULL DEFAULT 0,
    ceremony_order INTEGER NOT NULL DEFAULT 0,
    is_revealed INTEGER NOT NULL DEFAULT 0,
    ceremony_top_n INTEGER NOT NULL DEFAULT 5,
    UNIQUE(edition_id, slug)
  )`,
  `CREATE TABLE IF NOT EXISTS player_snapshots (
    edition_id TEXT NOT NULL REFERENCES editions(id) ON DELETE CASCADE,
    player_id TEXT NOT NULL,
    name TEXT NOT NULL,
    icon TEXT,
    goal_sound_url TEXT,
    rating REAL NOT NULL DEFAULT 0,
    created_at TEXT,
    first_session_date TEXT,
    prior_sessions INTEGER NOT NULL DEFAULT 0,
    prior_games INTEGER NOT NULL DEFAULT 0,
    season_sessions INTEGER NOT NULL DEFAULT 0,
    season_games INTEGER NOT NULL DEFAULT 0,
    wins INTEGER NOT NULL DEFAULT 0,
    draws INTEGER NOT NULL DEFAULT 0,
    losses INTEGER NOT NULL DEFAULT 0,
    goals INTEGER NOT NULL DEFAULT 0,
    assists INTEGER NOT NULL DEFAULT 0,
    gk_games INTEGER NOT NULL DEFAULT 0,
    clean_sheets INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (edition_id, player_id)
  )`,
  `CREATE TABLE IF NOT EXISTS eligible_players (
    category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    player_id TEXT NOT NULL,
    PRIMARY KEY (category_id, player_id)
  )`,
  `CREATE TABLE IF NOT EXISTS voters (
    id TEXT PRIMARY KEY,
    edition_id TEXT NOT NULL REFERENCES editions(id) ON DELETE CASCADE,
    player_id TEXT NOT NULL,
    player_name TEXT NOT NULL,
    access_code TEXT UNIQUE NOT NULL,
    invite_sent INTEGER NOT NULL DEFAULT 0,
    invite_sent_at TEXT,
    has_voted INTEGER NOT NULL DEFAULT 0,
    voted_at TEXT,
    UNIQUE(edition_id, player_id)
  )`,
  `CREATE TABLE IF NOT EXISTS votes (
    id TEXT PRIMARY KEY,
    edition_id TEXT NOT NULL REFERENCES editions(id) ON DELETE CASCADE,
    category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    voter_id TEXT NOT NULL REFERENCES voters(id) ON DELETE CASCADE,
    nominee_player_id TEXT NOT NULL,
    rank INTEGER NOT NULL,
    points INTEGER NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(category_id, voter_id, rank),
    UNIQUE(category_id, voter_id, nominee_player_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_votes_edition_cat ON votes(edition_id, category_id)`,
  `CREATE INDEX IF NOT EXISTS idx_voters_edition ON voters(edition_id)`,
  `CREATE INDEX IF NOT EXISTS idx_eligible_cat ON eligible_players(category_id)`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY,
    attempts INTEGER NOT NULL DEFAULT 0,
    window_start INTEGER NOT NULL
  )`,
];

const DEFAULT_EDITION_ID = "ed_2026_2";

const DEFAULT_CATEGORIES: Array<{
  id: string;
  slug: string;
  name: string;
  description: string;
  kind: "ranked" | "auto_stat";
  max_picks: number;
  points_config: number[];
  stat_metric: "goals" | "assists" | null;
  use_all_players: boolean;
  display_order: number;
  ceremony_order: number;
  ceremony_top_n: number;
}> = [
  {
    id: "cat_ballon_dor_2026_2",
    slug: "ballon-dor",
    name: "Ballon d'Or 2026.2",
    description:
      "Escolha o seu Top 10 da temporada. Pontuação oficial da France Football (15, 12, 10, 8, 7, 5, 4, 3, 2, 1).",
    kind: "ranked",
    max_picks: 10,
    points_config: [15, 12, 10, 8, 7, 5, 4, 3, 2, 1],
    stat_metric: null,
    use_all_players: true,
    display_order: 1,
    ceremony_order: 7,
    ceremony_top_n: 10,
  },
  {
    id: "cat_luva_de_ouro_2026_2",
    slug: "luva-de-ouro",
    name: "Luva de Ouro",
    description:
      "Melhor desempenho no gol durante a temporada 2026.2. Qualquer jogador pode ser votado. Top 3 (5, 3, 1).",
    kind: "ranked",
    max_picks: 3,
    points_config: [5, 3, 1],
    stat_metric: null,
    use_all_players: true,
    display_order: 2,
    ceremony_order: 6,
    ceremony_top_n: 5,
  },
  {
    id: "cat_revelacao_2026_2",
    slug: "revelacao",
    name: "Revelação",
    description:
      "Atleta que mais surpreendeu e se destacou entre os novos nomes da pelada. Top 3 (5, 3, 1).",
    kind: "ranked",
    max_picks: 3,
    points_config: [5, 3, 1],
    stat_metric: null,
    use_all_players: false,
    display_order: 3,
    ceremony_order: 5,
    ceremony_top_n: 5,
  },
  {
    id: "cat_melhor_casa_2026_2",
    slug: "melhor-casa",
    name: "Melhor Atleta de Casa",
    description:
      "Destaque entre os atletas do INF/UFG na temporada 2026.2. Top 3 (5, 3, 1).",
    kind: "ranked",
    max_picks: 3,
    points_config: [5, 3, 1],
    stat_metric: null,
    use_all_players: false,
    display_order: 4,
    ceremony_order: 4,
    ceremony_top_n: 5,
  },
  {
    id: "cat_melhor_estrangeiro_2026_2",
    slug: "melhor-estrangeiro",
    name: 'Melhor Atleta "Estrangeiro"',
    description:
      "Destaque entre os atletas de fora do INF/UFG na temporada 2026.2. Top 3 (5, 3, 1).",
    kind: "ranked",
    max_picks: 3,
    points_config: [5, 3, 1],
    stat_metric: null,
    use_all_players: false,
    display_order: 5,
    ceremony_order: 3,
    ceremony_top_n: 5,
  },
  {
    id: "cat_chuteira_de_ouro_2026_2",
    slug: "chuteira-de-ouro",
    name: "Chuteira de Ouro",
    description: "Artilheiro absoluto da temporada 2026.2 (estatística oficial do App-fut).",
    kind: "auto_stat",
    max_picks: 0,
    points_config: [],
    stat_metric: "goals",
    use_all_players: true,
    display_order: 6,
    ceremony_order: 2,
    ceremony_top_n: 3,
  },
  {
    id: "cat_garcom_de_ouro_2026_2",
    slug: "garcom-de-ouro",
    name: "Garçom de Ouro",
    description: "Líder absoluto em assistências da temporada 2026.2 (estatística oficial do App-fut).",
    kind: "auto_stat",
    max_picks: 0,
    points_config: [],
    stat_metric: "assists",
    use_all_players: true,
    display_order: 7,
    ceremony_order: 1,
    ceremony_top_n: 3,
  },
];

async function seedIfNeeded(db: Client) {
  const existing = await db.execute("SELECT id FROM editions LIMIT 1");
  if (existing.rows.length > 0) return;

  // Default voting deadline: 7 days from now
  const defaultDeadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  await db.execute({
    sql: `INSERT INTO editions (id, slug, title, subtitle, group_name, season_id, season_name, status, voting_ends_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      DEFAULT_EDITION_ID,
      "2026-2",
      "Ballon d'Or 2026.2",
      "Premiação oficial de encerramento da temporada SocietyFC",
      "SocietyFC",
      "31c3add5-6530-44e7-a844-688143bcb48f",
      "2026.2",
      "voting_open",
      defaultDeadline,
    ],
  });

  for (const cat of DEFAULT_CATEGORIES) {
    await db.execute({
      sql: `INSERT INTO categories (id, edition_id, slug, name, description, kind, max_picks, points_config, stat_metric, use_all_players, allow_self_vote, display_order, ceremony_order, ceremony_top_n)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      args: [
        cat.id,
        DEFAULT_EDITION_ID,
        cat.slug,
        cat.name,
        cat.description,
        cat.kind,
        cat.max_picks,
        JSON.stringify(cat.points_config),
        cat.stat_metric,
        cat.use_all_players ? 1 : 0,
        cat.display_order,
        cat.ceremony_order,
        cat.ceremony_top_n,
      ],
    });
  }

  // Load initial snapshot from data/seed-2026-2.json if available
  const seedPath = path.resolve(process.cwd(), "data", "seed-2026-2.json");
  if (fs.existsSync(seedPath)) {
    const raw = JSON.parse(fs.readFileSync(seedPath, "utf8")) as {
      players: Array<{
        id: string;
        name: string;
        icon: string | null;
        goal_sound_url?: string | null;
        rating: number | string;
        created_at: string | null;
        first_session_date: string | null;
        prior_sessions: number;
        prior_games: number;
        season_sessions: number;
        season_games: number;
        wins: number;
        draws: number;
        losses: number;
        goals: number;
        assists: number;
        gk_games: number;
        clean_sheets: number;
      }>;
    };

    const stmts = raw.players.map((p) => ({
      sql: `INSERT OR REPLACE INTO player_snapshots (
              edition_id, player_id, name, icon, goal_sound_url, rating, created_at, first_session_date,
              prior_sessions, prior_games, season_sessions, season_games,
              wins, draws, losses, goals, assists, gk_games, clean_sheets
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        DEFAULT_EDITION_ID,
        p.id,
        p.name,
        p.icon ?? null,
        p.goal_sound_url ?? null,
        Number(p.rating ?? 0),
        p.created_at ?? null,
        p.first_session_date ?? null,
        Number(p.prior_sessions ?? 0),
        Number(p.prior_games ?? 0),
        Number(p.season_sessions ?? 0),
        Number(p.season_games ?? 0),
        Number(p.wins ?? 0),
        Number(p.draws ?? 0),
        Number(p.losses ?? 0),
        Number(p.goals ?? 0),
        Number(p.assists ?? 0),
        Number(p.gk_games ?? 0),
        Number(p.clean_sheets ?? 0),
      ],
    }));

    if (stmts.length > 0) {
      await db.batch(stmts, "write");
    }
  }
}

async function runMigrations(db: Client) {
  const cols = await db.execute("PRAGMA table_info(categories)");
  const hasCeremonyTopN = cols.rows.some((r) => String(r.name) === "ceremony_top_n");
  if (!hasCeremonyTopN) {
    await db.execute(
      "ALTER TABLE categories ADD COLUMN ceremony_top_n INTEGER NOT NULL DEFAULT 5"
    );
    await db.execute(
      "UPDATE categories SET ceremony_top_n = 10 WHERE slug = 'ballon-dor'"
    );
    await db.execute(
      "UPDATE categories SET ceremony_top_n = 3 WHERE kind = 'auto_stat'"
    );
  }

  const hasCeremonyOrder = cols.rows.some((r) => String(r.name) === "ceremony_order");
  if (!hasCeremonyOrder) {
    await db.execute(
      "ALTER TABLE categories ADD COLUMN ceremony_order INTEGER NOT NULL DEFAULT 0"
    );
    // Ordem padrão invertida: Garçom primeiro ... Ballon d'Or por último!
    await db.execute(
      `UPDATE categories SET ceremony_order = CASE slug
        WHEN 'garcom-de-ouro' THEN 1
        WHEN 'chuteira-de-ouro' THEN 2
        WHEN 'melhor-estrangeiro' THEN 3
        WHEN 'melhor-casa' THEN 4
        WHEN 'revelacao' THEN 5
        WHEN 'luva-de-ouro' THEN 6
        WHEN 'ballon-dor' THEN 7
        ELSE display_order + 10
      END`
    );
  }

  const snapCols = await db.execute("PRAGMA table_info(player_snapshots)");
  const hasGoalSound = snapCols.rows.some((r) => String(r.name) === "goal_sound_url");
  if (!hasGoalSound) {
    await db.execute("ALTER TABLE player_snapshots ADD COLUMN goal_sound_url TEXT");
  }

  const edCols = await db.execute("PRAGMA table_info(editions)");
  const hasMinGames = edCols.rows.some((r) => String(r.name) === "min_games_to_be_voted");
  if (!hasMinGames) {
    await db.execute(
      "ALTER TABLE editions ADD COLUMN min_games_to_be_voted INTEGER NOT NULL DEFAULT 10"
    );
  }
}

export async function ensureDb(): Promise<Client> {
  const db = getDb();
  if (!initPromise) {
    initPromise = (async () => {
      for (const sql of SCHEMA_STATEMENTS) {
        await db.execute(sql);
      }
      await runMigrations(db);
      await seedIfNeeded(db);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return db;
}

export function mapEdition(row: Record<string, unknown>): Edition {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    subtitle: String(row.subtitle ?? ""),
    group_name: String(row.group_name ?? "SocietyFC"),
    season_id: String(row.season_id),
    season_name: String(row.season_name),
    status: String(row.status) as EditionStatus,
    voting_ends_at: String(row.voting_ends_at),
    min_games_to_be_voted: Number(row.min_games_to_be_voted ?? 10),
    created_at: String(row.created_at),
  };
}

export function mapCategory(row: Record<string, unknown>): Category {
  let points: number[] = [];
  try {
    points = JSON.parse(String(row.points_config ?? "[]"));
  } catch {
    points = [];
  }
  return {
    id: String(row.id),
    edition_id: String(row.edition_id),
    slug: String(row.slug),
    name: String(row.name),
    description: String(row.description ?? ""),
    kind: String(row.kind) as "ranked" | "auto_stat",
    max_picks: Number(row.max_picks ?? 0),
    points_config: points,
    stat_metric: (row.stat_metric ? String(row.stat_metric) : null) as
      | "goals"
      | "assists"
      | null,
    use_all_players: Boolean(Number(row.use_all_players ?? 1)),
    allow_self_vote: Boolean(Number(row.allow_self_vote ?? 0)),
    display_order: Number(row.display_order ?? 0),
    ceremony_order: Number(row.ceremony_order ?? row.display_order ?? 0),
    is_revealed: Boolean(Number(row.is_revealed ?? 0)),
    ceremony_top_n: Number(
      row.ceremony_top_n ??
        (String(row.slug) === "ballon-dor"
          ? 10
          : String(row.kind) === "auto_stat"
          ? 3
          : 5)
    ),
  };
}

export function mapPlayerSnapshot(row: Record<string, unknown>): PlayerSnapshot {
  return {
    edition_id: String(row.edition_id),
    player_id: String(row.player_id),
    name: String(row.name),
    icon: row.icon ? String(row.icon) : null,
    goal_sound_url: row.goal_sound_url ? String(row.goal_sound_url) : null,
    rating: Number(row.rating ?? 0),
    created_at: row.created_at ? String(row.created_at) : null,
    first_session_date: row.first_session_date ? String(row.first_session_date) : null,
    prior_sessions: Number(row.prior_sessions ?? 0),
    prior_games: Number(row.prior_games ?? 0),
    season_sessions: Number(row.season_sessions ?? 0),
    season_games: Number(row.season_games ?? 0),
    wins: Number(row.wins ?? 0),
    draws: Number(row.draws ?? 0),
    losses: Number(row.losses ?? 0),
    goals: Number(row.goals ?? 0),
    assists: Number(row.assists ?? 0),
    gk_games: Number(row.gk_games ?? 0),
    clean_sheets: Number(row.clean_sheets ?? 0),
  };
}

export async function getActiveEdition(slug?: string | null): Promise<Edition | null> {
  const db = await ensureDb();
  if (slug) {
    const res = await db.execute({
      sql: "SELECT * FROM editions WHERE slug = ? LIMIT 1",
      args: [slug],
    });
    return res.rows[0] ? mapEdition(res.rows[0] as Record<string, unknown>) : null;
  }
  const res = await db.execute("SELECT * FROM editions ORDER BY created_at DESC LIMIT 1");
  return res.rows[0] ? mapEdition(res.rows[0] as Record<string, unknown>) : null;
}

export async function getEditionCategories(editionId: string): Promise<Category[]> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: "SELECT * FROM categories WHERE edition_id = ? ORDER BY display_order ASC, name ASC",
    args: [editionId],
  });
  return res.rows.map((r) => mapCategory(r as Record<string, unknown>));
}

export async function getEditionPlayers(editionId: string): Promise<PlayerSnapshot[]> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT * FROM player_snapshots
          WHERE edition_id = ?
          ORDER BY (goals + assists) DESC, season_games DESC, name ASC`,
    args: [editionId],
  });
  return res.rows.map((r) => mapPlayerSnapshot(r as Record<string, unknown>));
}
