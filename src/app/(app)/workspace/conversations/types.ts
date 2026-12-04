// Shapes returned by the gateway's /v1/conversations API, mirrored here so
// every component in the room shares ONE contract instead of each guessing
// at the JSON again.

export interface Conversation {
  id: string;
  /** 'chat' or 'terminal' (a coding session's mind, keyed by its session id). */
  kind?: string;
  title: string;
  title_generated?: boolean;
  message_count: number;
  last_message_preview?: string;
  created_at?: string;
  updated_at?: string;
  primary_surface?: string;
  pinned?: boolean;
  archived?: boolean;
  session_id?: string;
}

export interface ThreadMessage {
  seq?: number;
  id?: string;
  role: string;
  content: string;
  type?: string;
  status?: string;
  ts?: string;
  surface?: string;
}

export interface ConversationListResponse {
  conversations: Conversation[];
  active_id: string | null;
  active_terminal_id?: string | null;
  count: number;
}

export interface MessagesResponse {
  messages: ThreadMessage[];
  has_more?: boolean;
  next_before_seq?: number | null;
}
