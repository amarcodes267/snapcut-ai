export type UserRole = 'user' | 'admin';
export type PlanId = 'free' | 'pro_monthly';
export type SubscriptionStatus = 'active' | 'cancelled' | 'expired' | 'past_due';
export type UploadStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'expired';
export type TransactionStatus = 'created' | 'paid' | 'failed' | 'refunded';
export type TransactionType = 'subscription' | 'credit_pack';
export type LogLevel = 'info' | 'warn' | 'error';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreditBalance {
  id: string;
  user_id: string;
  daily_quota: number;
  daily_used: number;
  pack_credits: number;
  total_used: number;
  last_reset_at: string;
  updated_at: string;
}

export interface SubscriptionRecord {
  id: string;
  user_id: string;
  plan_id: PlanId;
  status: SubscriptionStatus;
  razorpay_subscription_id: string | null;
  current_period_start: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  created_at: string;
  updated_at: string;
}

export interface UploadRecord {
  id: string;
  user_id: string;
  original_filename: string;
  original_url: string;
  original_public_id: string;
  result_url: string | null;
  result_public_id: string | null;
  file_size_bytes: number;
  width: number;
  height: number;
  mime_type: string;
  status: UploadStatus;
  processing_time_ms: number | null;
  ai_provider: string | null;
  error_message: string | null;
  download_count: number;
  last_downloaded_at: string | null;
  expires_at: string;
  created_at: string;
}

export interface TransactionRecord {
  id: string;
  user_id: string;
  type: TransactionType;
  plan_or_pack_id: string;
  credits_added: number;
  amount_paise: number;
  currency: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  razorpay_signature: string | null;
  status: TransactionStatus;
  created_at: string;
  updated_at: string;
}

export interface ApiKeyRecord {
  id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  key_hash: string;
  rate_limit_per_min: number;
  requests_count: number;
  window_started_at: string;
  window_request_count: number;
  last_used_at: string | null;
  is_active: boolean;
  created_at: string;
}

export type CreditLedgerEntryType = 'consume' | 'refund' | 'pack_purchase' | 'admin_adjustment';
export type CreditLedgerSource =
  | 'daily_quota'
  | 'pack_credits'
  | 'pro_monthly'
  | 'razorpay_pack'
  | 'admin';

export interface CreditLedgerRecord {
  id: string;
  user_id: string;
  entry_type: CreditLedgerEntryType;
  source: CreditLedgerSource;
  amount: number;
  reference_id: string;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface DownloadCountRpcResult {
  ok: boolean;
  upload_id?: string;
  download_count?: number;
  last_downloaded_at?: string;
  reason?: string;
  status?: UploadStatus;
}

export interface ConsumeCreditRpcResult {
  allowed: boolean;
  duplicate?: boolean;
  plan?: PlanId;
  source?: 'daily_quota' | 'pack_credits' | 'pro_monthly';
  unlimited?: boolean;
  remaining?: number;
  reference_id?: string;
  ledger_id?: string;
  reason?: string;
}

export interface RefundCreditRpcResult {
  ok: boolean;
  refunded: boolean;
  duplicate?: boolean;
  ledger_id?: string;
  reference_id?: string;
  source?: 'daily_quota' | 'pack_credits' | 'pro_monthly';
  restored_to?: string;
  daily_used?: number;
  pack_credits?: number;
  total_used?: number;
  reason?: string;
}

export interface TrackApiKeyRpcResult {
  ok: boolean;
  allowed: boolean;
  status: number;
  api_key_id?: string;
  user_id?: string;
  rate_limit_per_min?: number;
  requests_count?: number;
  remaining_in_window?: number;
  retry_after_seconds?: number;
  window_reset_at?: string;
  reason?: string;
}

export interface ContactInquiryRecord {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'read' | 'replied' | 'archived' | 'spam';
  source: string;
  client_hash: string | null;
  dedupe_key: string | null;
  email_notified: boolean;
  email_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface LogRecord {
  id: string;
  user_id: string | null;
  source: 'frontend' | 'n8n_process' | 'n8n_razorpay' | 'n8n_cleanup' | 'public_api';
  level: LogLevel;
  event: string;
  message: string;
  metadata: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

export interface Database {
  public: {
    Tables: {
      users: {
        Row: UserProfile;
        Insert: Partial<UserProfile> & { id: string; email: string };
        Update: Partial<UserProfile>;
      };
      credits: {
        Row: CreditBalance;
        Insert: Partial<CreditBalance> & { user_id: string };
        Update: Partial<CreditBalance>;
      };
      subscriptions: {
        Row: SubscriptionRecord;
        Insert: Partial<SubscriptionRecord> & { user_id: string; plan_id: PlanId };
        Update: Partial<SubscriptionRecord>;
      };
      uploads: {
        Row: UploadRecord;
        Insert: Partial<UploadRecord> & {
          user_id: string;
          original_filename: string;
          original_url: string;
          original_public_id: string;
          file_size_bytes: number;
          width: number;
          height: number;
          mime_type: string;
          expires_at: string;
        };
        Update: Partial<UploadRecord>;
      };
      transactions: {
        Row: TransactionRecord;
        Insert: Partial<TransactionRecord> & {
          user_id: string;
          type: TransactionType;
          plan_or_pack_id: string;
          amount_paise: number;
          razorpay_order_id: string;
        };
        Update: Partial<TransactionRecord>;
      };
      api_keys: {
        Row: ApiKeyRecord;
        Insert: Partial<ApiKeyRecord> & {
          user_id: string;
          name: string;
          key_prefix: string;
          key_hash: string;
        };
        Update: Partial<ApiKeyRecord>;
      };
      credit_ledger: {
        Row: CreditLedgerRecord;
        Insert: Partial<CreditLedgerRecord> & {
          user_id: string;
          entry_type: CreditLedgerEntryType;
          source: CreditLedgerSource;
          amount: number;
          reference_id: string;
        };
        Update: never;
      };
      contact_inquiries: {
        Row: ContactInquiryRecord;
        Insert: Pick<ContactInquiryRecord, 'name' | 'email' | 'subject' | 'message'>;
        Update: Partial<Pick<ContactInquiryRecord, 'status' | 'updated_at'>>;
      };
      logs: {
        Row: LogRecord;
        Insert: Partial<LogRecord> & {
          source: LogRecord['source'];
          level: LogLevel;
          event: string;
          message: string;
        };
        Update: Partial<LogRecord>;
      };
    };
    Functions: {
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_pro_user: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      increment_download_count: {
        Args: { p_upload_id: string };
        Returns: DownloadCountRpcResult;
      };
      consume_user_credit: {
        Args: { p_user_id: string; p_reference_id?: string | null };
        Returns: ConsumeCreditRpcResult;
      };
      refund_user_credit: {
        Args: {
          p_user_id: string;
          p_reference_id: string;
          p_source?: 'daily_quota' | 'pack_credits' | 'pro_monthly' | null;
          p_reason?: string;
        };
        Returns: RefundCreditRpcResult;
      };
      add_pack_credits: {
        Args: { p_user_id: string; p_credits: number; p_reference_id?: string | null };
        Returns: {
          ok: boolean;
          duplicate?: boolean;
          pack_credits?: number;
          ledger_id?: string;
          reference_id?: string;
          reason?: string;
        };
      };
      track_api_key_usage: {
        Args: { p_key_hash: string };
        Returns: TrackApiKeyRpcResult;
      };
      submit_contact_inquiry: {
        Args: {
          p_name: string;
          p_email: string;
          p_subject: string;
          p_message: string;
          p_client_hash?: string | null;
          p_dedupe_key?: string | null;
        };
        Returns: {
          ok: boolean;
          duplicate?: boolean;
          status: number;
          inquiry_id?: string;
          message?: string;
          reason?: string;
        };
      };
      update_contact_email_status: {
        Args: { p_inquiry_id: string; p_sent: boolean; p_error?: string | null };
        Returns: { ok: boolean; inquiry_id?: string; email_notified?: boolean; reason?: string };
      };
      cancel_my_subscription: {
        Args: { p_cancel?: boolean };
        Returns: {
          ok: boolean;
          duplicate?: boolean;
          status: number;
          subscription_id?: string;
          cancel_at_period_end?: boolean;
          current_period_start?: string;
          current_period_end?: string | null;
          reason?: string;
          message: string;
        };
      };
      expire_overdue_subscriptions: {
        Args: Record<string, never>;
        Returns: {
          ok: boolean;
          expired_count: number;
          cancelled_count: number;
          reverted_to_free_count: number;
          executed_at: string;
        };
      };
    };
  };
}
