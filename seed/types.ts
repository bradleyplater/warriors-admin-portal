// Local, seed-only types mirroring docs/03-data-model.md's target shapes.
// Not shared with application code — KAN-13 owns the real schema layer.

export type Position = "Forward" | "Defence" | "Goaltender";

export type GameType = "CHALLENGE" | "BOTBC" | "LLIHC" | "NIHC";

export type GoalType = "EVEN" | "PP" | "SH" | "PS" | "EN" | "SO";

export type PenaltyCode =
  | "TRIP"
  | "ROUGH"
  | "CHECK"
  | "CROSS"
  | "HOOK"
  | "INTRF"
  | "TOOM"
  | "HOLD"
  | "SLASH"
  | "BOARD"
  | "FIGHT";

export interface Season {
  _id: string; // "SSN2526"
  name: string; // "25/26"
  active?: boolean; // the website's current season; at most one
  createdAt: Date;
  updatedAt: Date;
}

export interface Team {
  _id: string; // "TM551420"
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Player {
  _id: string; // "PLR502819"
  firstName: string;
  surname: string;
  number?: number; // 1-99; required for active players, may be absent for inactive ones
  positions: Position[];
  active: boolean;
  nickname?: string;
  photo?: { key: string };
  teamId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Opponent {
  _id: string; // "OPN######"
  name: string;
  logo?: {
    key: string; // "opponents/<id>/logo-<ms>.<ext>"
    contentType: "image/svg+xml" | "image/png" | "image/jpeg" | "image/webp";
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface UpcomingGame {
  _id: string; // "UPG######"
  opponentId: string;
  date: string; // "YYYY-MM-DD", UK local
  time: string; // "HH:mm", 24h
  location: "HOME" | "AWAY";
  venue?: string; // away games only
  type: "CHALLENGE" | "LLIHC" | "BOTBC";
  createdAt: Date;
  updatedAt: Date;
}

export interface Goal {
  _id: string; // "GOL######"
  scoredBy: string; // playerId, must be in roster
  assist1?: string;
  assist2?: string;
  minute: number;
  second: number;
  type: GoalType;
}

export interface Penalty {
  _id: string; // "PEN######"
  offender: string; // playerId in roster, or "BENCH"
  minute: number;
  second: number;
  type: PenaltyCode;
  duration: number;
}

export interface OpponentGoal {
  _id: string; // "OGL######"
  scoredBy: string; // free-text name
  minute: number;
  second: number;
  type: GoalType;
}

export interface OpponentPenalty {
  _id: string; // "OPP######"
  offender: string; // free-text name
  minute: number;
  second: number;
  type: PenaltyCode;
  duration: number;
}

export interface Game {
  _id: string; // "GME221248"
  date: Date;
  seasonId: string;
  type: GameType;
  location: "HOME" | "AWAY";
  team: {
    id: string;
    roster: Array<{ playerId: string }>;
    goals: Goal[];
    penalties: Penalty[];
  };
  opponentTeam: {
    opponentId: string; // "OPN######"
    goals: OpponentGoal[];
    penalties: OpponentPenalty[];
  };
  netminderPlayerId?: string;
  manOfTheMatchPlayerId?: string;
  warriorOfTheGamePlayerId?: string;
  createdAt: Date;
  updatedAt: Date;
}
