export interface Player {
  player_id: string;
  username: string;
  display_name: string | null;
  gems: number;
  coins: number;
  email: string | null;
  phone: string | null;
  email_verified: boolean;
  phone_verified: boolean;
}

export type Channel = "email" | "phone";

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_at: string;
  refresh_expires_at: string;
  player: Player;
}

export interface RegisterResponse {
  player: Player;
  verification_sent_to: string[];
  debug_codes?: Record<string, string> | null;
}

export interface VerifyRequestResponse {
  status: string;
  channel: Channel;
  debug_code?: string | null;
}

export interface VerifyContactResponse {
  status: string;
  channel: Channel;
  email_verified: boolean;
  phone_verified: boolean;
}

export interface ForgotPasswordResponse {
  status: string;
  debug_code?: string | null;
}

export interface ChangePasswordResponse {
  status: string;
  revoked_sessions: number;
}

export interface StatusResponse {
  status: string;
}

export interface PublicPlayer {
  player_id: string;
  username: string | null;
  display_name: string | null;
  email_verified: boolean;
  phone_verified: boolean;
}

export interface FriendItem {
  friend_id: string;
  username: string | null;
  display_name: string | null;
  status: string;
  accepted_at: string | null;
}

export interface FriendRequestItem {
  from_id: string;
  from_username: string | null;
  from_display_name: string | null;
  status: string;
  created_at: string | null;
}

export interface ModerationItem {
  player_id: string;
  username: string | null;
  display_name: string | null;
  created_at: string | null;
}

export interface FriendsListResponse {
  player_id: string;
  friends: FriendItem[];
}

export interface FriendRequestsResponse {
  player_id: string;
  requests: FriendRequestItem[];
}

export interface ModerationListResponse {
  player_id: string;
  kind: "block" | "mute";
  items: ModerationItem[];
}

export interface FriendRequestBodyResponse {
  status: string;
  from_id: string;
  to_id: string;
}

export interface ModerationActionResult {
  status: string;
  target_id: string;
}

export interface LobbyPlayer {
  player_id: string;
  player_index: number;
  username: string | null;
  display_name: string | null;
}

export interface Lobby {
  game_id: string;
  status: string;
  join_code: string;
  is_public: boolean;
  max_players: number;
  player_count: number;
  players: LobbyPlayer[];
  created_at: string | null;
  last_activity_at: string | null;
  turn_timeout_seconds: number;
}

export interface JoinLobbyResponse extends Lobby {
  auto_started: boolean;
}

export interface GameStatePlayer {
  index: number;
  player_id: string;
  pieces: number[];
  hand: string[];
  pending_effects: Array<Record<string, unknown>>;
}

export interface GameState {
  players: GameStatePlayer[];
  current_player: number;
  turn_count: number;
  last_roll: number[];
  extra_rolls_remaining: number;
  rules: Record<string, unknown>;
  winner: number | null;
  forfeited: number[];
  global_effects: Record<string, unknown>;
  player_effects: Record<string, Record<string, number>>;
  tethers: unknown[];
  parasites: unknown[];
  toll_booths: Record<string, number>;
  status: string;
  join_code: string | null;
  max_players: number;
  turn_started_at: string | null;
  turn_timeout_seconds: number;
}

export interface StartLobbyResponse extends Lobby {
  state: GameState;
}

export interface GameSummary {
  game_id: string;
  status: string;
  join_code: string | null;
  is_public: boolean;
  max_players: number;
  player_count: number;
  winner_index: number | null;
  created_at: string | null;
  last_activity_at: string | null;
  turn_timeout_seconds: number;
}

export interface GamesListResponse {
  games: GameSummary[];
}

export interface PublicLobbyListResponse {
  games: Lobby[];
}

export interface LeaveLobbyResponse {
  status: string;
  game_id?: string;
  player_count?: number;
}

export interface WsTicketResponse {
  ticket: string;
  expires_at: string;
}

export interface StateResponse {
  state: GameState;
}

export interface ForfeitGameResponse {
  state: GameState;
}

export interface GameChatMessage {
  id: number;
  player_id: string;
  message: string;
  timestamp: string | null;
  type: string;
}

export interface GameChatResponse {
  game_id: string;
  messages: GameChatMessage[];
}

export interface DirectMessage {
  id: number;
  sender_id: string;
  receiver_id: string;
  message: string;
  timestamp: string | null;
  type: string;
}

export interface DirectChatResponse {
  player_a: string;
  player_b: string;
  messages: DirectMessage[];
}

export interface DirectMessageResponse {
  message: DirectMessage;
}

export interface GameChatMessageResponse {
  message: GameChatMessage;
}

export interface ReportResponse {
  status: string;
  report_id: number;
}

export type FeedbackCategory = "bug" | "idea";

export interface FeedbackResponse {
  status: string;
  feedback_id: number;
  category: FeedbackCategory;
  created_at: string | null;
}

export type NotificationPriority = "normal" | "important";

export interface AdminNotification {
  id: number;
  title: string | null;
  message: string;
  priority: NotificationPriority;
  created_at: string | null;
  read: boolean;
}

export interface NotificationsResponse {
  notifications: AdminNotification[];
  unread_count: number;
}

export interface NotificationReadResponse {
  status: string;
  notification_id: number;
}

export interface RollResponse {
  dice: number[];
  skipped: boolean;
  no_moves: boolean;
  turn_ended: boolean;
  state: GameState;
}

export interface DeleteGameResponse {
  status: string;
  game_id?: string;
}

export interface ApiError {
  /** HTTP status code, or 0 for network/timeout failures. */
  status: number;
  /** Persian, user-facing message. */
  message: string;
  /** Raw backend detail, kept for dev/debug only (never shown raw). */
  code?: string;
  /** Present on 429 responses when the server sent Retry-After. */
  retryAfterSeconds?: number;
  /** Client timestamp when the 429 was received (for countdown). */
  receivedAt?: number;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };
