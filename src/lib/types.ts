export type EditionStatus =
  | "draft"
  | "voting_open"
  | "voting_closed"
  | "ceremony"
  | "published";

export type CategoryKind = "ranked" | "auto_stat";

export interface Edition {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  group_name: string;
  season_id: string;
  season_name: string;
  status: EditionStatus;
  voting_ends_at: string; // ISO 8601
  min_games_to_be_voted: number;
  created_at: string;
}

export interface Category {
  id: string;
  edition_id: string;
  slug: string;
  name: string;
  description: string;
  kind: CategoryKind;
  max_picks: number;
  points_config: number[]; // e.g. [15,12,10,8,7,5,4,3,2,1] or [5,3,1]
  stat_metric: "goals" | "assists" | null;
  use_all_players: boolean;
  allow_self_vote: boolean;
  display_order: number;
  ceremony_order: number;
  is_revealed: boolean;
  ceremony_top_n: number;
}

export interface PlayerSnapshot {
  edition_id: string;
  player_id: string;
  name: string;
  icon: string | null;
  goal_sound_url: string | null;
  rating: number;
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
}

export interface Voter {
  id: string;
  edition_id: string;
  player_id: string;
  player_name: string;
  access_code: string;
  invite_sent: boolean;
  invite_sent_at: string | null;
  has_voted: boolean;
  voted_at: string | null;
}

export interface RankedStanding {
  rank: number;
  player_id: string;
  name: string;
  icon: string | null;
  goal_sound_url?: string | null;
  points: number;
  first_place_votes: number;
  second_place_votes: number;
  third_place_votes: number;
  total_mentions: number;
  stat_value?: number;
  stats: {
    season_games: number;
    season_sessions: number;
    wins: number;
    goals: number;
    assists: number;
    gk_games: number;
    clean_sheets: number;
    rating: number;
  };
}

export interface CategoryResult {
  category: Category;
  total_voters: number;
  standings: RankedStanding[];
}
