import { ensureDb, getEditionCategories, getEditionPlayers } from "./db";
import type { CategoryResult, PlayerSnapshot, RankedStanding } from "./types";

function toStats(p: PlayerSnapshot | undefined) {
  return {
    season_games: p?.season_games ?? 0,
    season_sessions: p?.season_sessions ?? 0,
    wins: p?.wins ?? 0,
    goals: p?.goals ?? 0,
    assists: p?.assists ?? 0,
    gk_games: p?.gk_games ?? 0,
    clean_sheets: p?.clean_sheets ?? 0,
    rating: p?.rating ?? 0,
  };
}

export async function computeEditionResults(
  editionId: string
): Promise<CategoryResult[]> {
  const db = await ensureDb();
  const [categories, players, votesRes] = await Promise.all([
    getEditionCategories(editionId),
    getEditionPlayers(editionId),
    db.execute({
      sql: "SELECT category_id, voter_id, nominee_player_id, rank, points FROM votes WHERE edition_id = ?",
      args: [editionId],
    }),
  ]);

  const playerMap = new Map<string, PlayerSnapshot>();
  for (const p of players) playerMap.set(p.player_id, p);

  const votesByCat = new Map<
    string,
    Array<{ voter_id: string; nominee_player_id: string; rank: number; points: number }>
  >();

  for (const row of votesRes.rows) {
    const catId = String(row.category_id);
    const list = votesByCat.get(catId) ?? [];
    list.push({
      voter_id: String(row.voter_id),
      nominee_player_id: String(row.nominee_player_id),
      rank: Number(row.rank),
      points: Number(row.points),
    });
    votesByCat.set(catId, list);
  }

  const results: CategoryResult[] = [];

  for (const category of categories) {
    if (category.kind === "auto_stat") {
      const metric = category.stat_metric === "assists" ? "assists" : "goals";
      const sorted = [...players]
        .filter((p) => p[metric] > 0)
        .sort((a, b) => {
          if (b[metric] !== a[metric]) return b[metric] - a[metric];
          // Desempate: menos jogos (melhor média), depois a outra métrica
          if (a.season_games !== b.season_games) return a.season_games - b.season_games;
          const other = metric === "goals" ? "assists" : "goals";
          return b[other] - a[other];
        })
        .slice(0, 10);

      const standings: RankedStanding[] = sorted.map((p, idx) => ({
        rank: idx + 1,
        player_id: p.player_id,
        name: p.name,
        icon: p.icon,
        goal_sound_url: p.goal_sound_url,
        points: p[metric],
        first_place_votes: 0,
        second_place_votes: 0,
        third_place_votes: 0,
        total_mentions: 0,
        stat_value: p[metric],
        stats: toStats(p),
      }));

      results.push({
        category,
        total_voters: 0,
        standings,
      });
      continue;
    }

    // Ranked voting category
    const catVotes = votesByCat.get(category.id) ?? [];
    const distinctVoters = new Set(catVotes.map((v) => v.voter_id));

    const scoreMap = new Map<
      string,
      {
        points: number;
        first: number;
        second: number;
        third: number;
        mentions: number;
      }
    >();

    for (const v of catVotes) {
      const curr = scoreMap.get(v.nominee_player_id) ?? {
        points: 0,
        first: 0,
        second: 0,
        third: 0,
        mentions: 0,
      };
      curr.points += v.points;
      curr.mentions += 1;
      if (v.rank === 1) curr.first += 1;
      if (v.rank === 2) curr.second += 1;
      if (v.rank === 3) curr.third += 1;
      scoreMap.set(v.nominee_player_id, curr);
    }

    const sorted = Array.from(scoreMap.entries()).sort((a, b) => {
      if (b[1].points !== a[1].points) return b[1].points - a[1].points;
      if (b[1].first !== a[1].first) return b[1].first - a[1].first;
      if (b[1].second !== a[1].second) return b[1].second - a[1].second;
      if (b[1].third !== a[1].third) return b[1].third - a[1].third;
      return b[1].mentions - a[1].mentions;
    });

    const standings: RankedStanding[] = sorted.map(([pid, sc], idx) => {
      const p = playerMap.get(pid);
      return {
        rank: idx + 1,
        player_id: pid,
        name: p?.name ?? "Jogador",
        icon: p?.icon ?? null,
        goal_sound_url: p?.goal_sound_url ?? null,
        points: sc.points,
        first_place_votes: sc.first,
        second_place_votes: sc.second,
        third_place_votes: sc.third,
        total_mentions: sc.mentions,
        stats: toStats(p),
      };
    });

    results.push({
      category,
      total_voters: distinctVoters.size,
      standings,
    });
  }

  return results;
}
