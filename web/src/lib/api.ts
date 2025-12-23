// --- Feedback API (NEW) ---
export type FeedbackRating = 'helpful' | 'not_helpful';

export interface FeedbackParams {
  user: User;

  rating: FeedbackRating;

  // which assistant msg is being rated (optional but recommended)
  assistantMessageId?: string;

  // texts
  assistantText: string;
  userText?: string;

  // UI details
  tags?: string[];        // optional: structured tags
  comment?: string;       // optional free-text

  // context
  refs?: string[];        // optional
  learningMode?: LearningMode;
  docType?: FileType | string;

  timestampMs?: number;
}

export async function apiFeedback(params: FeedbackParams) {
  const res = await fetch('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user_id: params.user.email,
      rating: params.rating,
      assistant_message_id: params.assistantMessageId ?? null,

      assistant_text: params.assistantText,
      user_text: (params.userText ?? '').trim(),

      // If your backend supports tags, send tags directly.
      // If not, still safe to send; FastAPI will reject unknown fields unless you allow extra.
      // So: by default send tags ONLY if you add backend field. Otherwise comment-merge in UI layer.
      tags: params.tags ?? [],

      comment: (params.comment ?? '').trim(),
      refs: params.refs ?? [],

      learning_mode: params.learningMode ? modeMap[params.learningMode] : undefined,
      doc_type:
        typeof params.docType === 'string'
          ? params.docType
          : params.docType
          ? docTypeMap[params.docType]
          : undefined,

      timestamp_ms: params.timestampMs ?? Date.now(),
    }),
  });

  return mustJson<{ ok: boolean }>(res);
}
