import { requestWithRetry } from '@/lib/axios';
import { env, integrationStatus } from '@/lib/env';
import { requireSupabase } from '@/lib/supabase';
import type { TransactionRecord, TransactionType } from '@/types/database';

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void;
      on: (event: string, handler: (response: unknown) => void) => void;
    };
  }
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
  };
  theme?: {
    color?: string;
  };
  handler: (response: RazorpaySuccessResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

export interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface CreateOrderResponse {
  order_id: string;
  amount_paise: number;
  currency: string;
  transaction_id: string;
}

export async function createRazorpayOrder(params: {
  accessToken: string;
  userId: string;
  type: TransactionType;
  planOrPackId: string;
}): Promise<CreateOrderResponse> {
  if (!integrationStatus.razorpay || !env.VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL) {
    throw new Error(
      'Razorpay billing webhooks are not configured. Set VITE_RAZORPAY_KEY_ID and VITE_N8N_RAZORPAY_* webhook URLs.',
    );
  }

  // Non-idempotent POST: never auto-retry order creation to prevent duplicate Razorpay orders
  return requestWithRetry<CreateOrderResponse>(
    {
      method: 'POST',
      url: env.VITE_N8N_RAZORPAY_ORDER_WEBHOOK_URL,
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
      },
      data: {
        user_id: params.userId,
        type: params.type,
        plan_or_pack_id: params.planOrPackId,
      },
    },
    0,
  );
}

export async function verifyRazorpayPayment(params: {
  accessToken: string;
  userId: string;
  transactionId: string;
  response: RazorpaySuccessResponse;
}): Promise<{ verified: boolean; message: string }> {
  if (!env.VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL) {
    throw new Error('Payment verification webhook URL is not configured.');
  }

  return requestWithRetry<{ verified: boolean; message: string }>({
    method: 'POST',
    url: env.VITE_N8N_RAZORPAY_VERIFY_WEBHOOK_URL,
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
    },
    data: {
      user_id: params.userId,
      transaction_id: params.transactionId,
      razorpay_order_id: params.response.razorpay_order_id,
      razorpay_payment_id: params.response.razorpay_payment_id,
      razorpay_signature: params.response.razorpay_signature,
    },
  });
}

export function openRazorpayCheckout(params: {
  order: CreateOrderResponse;
  description: string;
  customerEmail?: string;
  customerName?: string;
  onSuccess: (response: RazorpaySuccessResponse) => void;
  onDismiss?: () => void;
  onFailure?: (err: unknown) => void;
}): void {
  if (!env.VITE_RAZORPAY_KEY_ID) {
    throw new Error('VITE_RAZORPAY_KEY_ID is missing.');
  }
  if (!window.Razorpay) {
    throw new Error('Razorpay Checkout SDK failed to load. Please disable ad blockers and retry.');
  }

  const instance = new window.Razorpay({
    key: env.VITE_RAZORPAY_KEY_ID,
    amount: params.order.amount_paise,
    currency: params.order.currency,
    name: 'SnapCut AI',
    description: params.description,
    order_id: params.order.order_id,
    prefill: {
      name: params.customerName,
      email: params.customerEmail,
    },
    theme: {
      color: '#7C3AED',
    },
    handler: params.onSuccess,
    modal: {
      ondismiss: params.onDismiss,
    },
  });

  instance.on('payment.failed', (resp) => {
    params.onFailure?.(resp);
  });

  instance.open();
}

export interface SubscriptionLifecycleResult {
  ok: boolean;
  duplicate?: boolean;
  status: number;
  subscription_id?: string;
  cancel_at_period_end?: boolean;
  current_period_start?: string;
  current_period_end?: string | null;
  reason?: string;
  message: string;
}

export async function cancelOrResumeMySubscription(
  cancel: boolean,
): Promise<SubscriptionLifecycleResult> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('cancel_my_subscription', {
    p_cancel: cancel,
  });

  if (error) {
    throw new Error(error.message);
  }

  const result = data as SubscriptionLifecycleResult | null;
  if (!result || !result.ok) {
    throw new Error(result?.message || result?.reason || 'Unable to update subscription status.');
  }

  return result;
}

export async function fetchUserTransactions(userId: string): Promise<TransactionRecord[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('transactions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw new Error(error.message);
  return (data ?? []) as TransactionRecord[];
}
