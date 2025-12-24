import React, { useMemo, useState } from 'react';
import { Button } from './ui/button';
import {
  Copy,
  ThumbsUp,
  ThumbsDown,
  ChevronDown,
  ChevronUp,
  Check,
  X,
} from 'lucide-react';
import { Badge } from './ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';
import { Textarea } from './ui/textarea';
import type { Message as MessageType } from '../App';
import { toast } from 'sonner';
import clareAvatar from '../assets/dfe44dab3ad8cd93953eac4a3e68bd1a5f999653.png';

// Feedback API
import {
  apiFeedback,
  type User as ApiUser,
  type LearningMode as ApiLearningMode,
  type FileType as ApiFileType,
  type FeedbackRating,
} from '../lib/api';

// Markdown rendering
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MessageProps {
  key?: React.Key;
  message: MessageType;
  showSenderInfo?: boolean;

  user?: ApiUser | null;
  learningMode?: ApiLearningMode;
  docType?: ApiFileType | string;
  refs?: string[];
  getContextUserText?: () => string;
}

const FEEDBACK_TAGS: Record<FeedbackRating, string[]> = {
  not_helpful: [
    'Code was incorrect',
    "Shouldn't have used Memory",
    "Don't like the personality",
    "Don't like the style",
    'Not factually correct',
  ],
  helpful: [
    'Accurate and helpful',
    'Clear explanation',
    'Good examples',
    'Solved my problem',
    'Well structured',
  ],
};

// ✅ minimal “unescape” to fix backend returning \*\*bold\*\* or \*italic\*
// - Only touches \* and \_
// - Leaves everything else intact
function normalizeMarkdown(s: string) {
  if (!s) return '';
  return s.replace(/\\\*/g, '*').replace(/\\_/g, '_');
}

export function Message({
  message,
  showSenderInfo = false,
  user = null,
  learningMode,
  docType,
  refs,
  getContextUserText,
}: MessageProps) {
  const [feedback, setFeedback] = useState<FeedbackRating | null>(null);
  const [copied, setCopied] = useState(false);
  const [referencesOpen, setReferencesOpen] = useState(false);
  const [showFeedbackArea, setShowFeedbackArea] = useState(false);
  const [feedbackType, setFeedbackType] = useState<FeedbackRating | null>(null);

  const [feedbackText, setFeedbackText] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const isUser = message.role === 'user';

  const md = useMemo(() => {
    // ✅ ONLY assistant needs markdown rendering
    if (isUser) return '';
    return normalizeMarkdown(message.content || '');
  }, [isUser, message.content]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    toast.success('Message copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFeedbackClick = (type: FeedbackRating) => {
    if (feedback === type) {
      setFeedback(null);
      setShowFeedbackArea(false);
      setFeedbackType(null);
      setFeedbackText('');
      setSelectedTags([]);
      return;
    }
    setFeedback(type);
    setFeedbackType(type);
    setShowFeedbackArea(true);
  };

  const handleFeedbackClose = () => {
    setShowFeedbackArea(false);
    setFeedbackType(null);
    setFeedbackText('');
    setSelectedTags([]);
  };

  const handleTagToggle = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleFeedbackSubmit = async () => {
    if (!feedbackType) return;

    if (!user?.email) {
      toast.error('Please login to submit feedback.');
      return;
    }

    const assistantText = (message.content || '').trim();
    const userText = (getContextUserText ? getContextUserText() : '').trim();
    const refsToSend = refs && refs.length > 0 ? refs : (message.references ?? []);

    setSubmitting(true);
    try {
      await apiFeedback({
        user,
        rating: feedbackType,
        assistantMessageId: message.id,
        assistantText,
        userText,
        tags: selectedTags,
        comment: feedbackText,
        refs: refsToSend,
        learningMode,
        docType,
        timestampMs: Date.now(),
      });

      toast.success('Thanks — feedback recorded.');
      handleFeedbackClose();
    } catch (e: any) {
      console.error('[feedback] submit failed:', e);
      toast.error(e?.message ? `Feedback failed: ${e.message}` : 'Feedback failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={`flex gap-3 ${isUser && !showSenderInfo ? 'justify-end' : 'justify-start'}`}>
      {/* Avatar */}
      {showSenderInfo && message.sender ? (
        <div
          className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
            message.sender.isAI ? 'overflow-hidden bg-white' : 'bg-muted'
          }`}
        >
          {message.sender.isAI ? (
            <img src={clareAvatar} alt="Clare" className="w-full h-full object-cover" />
          ) : (
            <span className="text-sm">
              {message.sender.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .toUpperCase()}
            </span>
          )}
        </div>
      ) : !isUser ? (
        <div className="w-8 h-8 rounded-full overflow-hidden bg-white flex items-center justify-center flex-shrink-0">
          <img src={clareAvatar} alt="Clare" className="w-full h-full object-cover" />
        </div>
      ) : null}

      <div className={`flex flex-col gap-2 max-w-[80%] ${isUser && !showSenderInfo ? 'items-end' : 'items-start'}`}>
        {/* Sender name */}
        {showSenderInfo && message.sender && (
          <div className="flex items-center gap-2 px-1">
            <span className="text-xs">{message.sender.name}</span>
            {message.sender.isAI && (
              <Badge variant="secondary" className="text-xs h-4 px-1">
                AI
              </Badge>
            )}
          </div>
        )}

        {/* Bubble */}
        <div
          className={`
            rounded-2xl px-4 py-3
            ${isUser && !showSenderInfo ? 'bg-primary text-primary-foreground' : 'bg-muted'}
          `}
        >
          {isUser ? (
            <p className="whitespace-pre-wrap">{message.content}</p>
          ) : (
            <>
              {/* ✅ VISUAL BUILD MARKER: if you see this "MD" badge, HF is using the new build */}
              <div className="mb-2">
                <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                  MD
                </Badge>
              </div>

              <div className="prose prose-sm max-w-none dark:prose-invert">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    p: ({ children }) => (
                      <p className="whitespace-pre-wrap leading-relaxed mb-2 last:mb-0">{children}</p>
                    ),
                    ul: ({ children }) => <ul className="list-disc pl-5 my-2">{children}</ul>,
                    ol: ({ children }) => <ol className="list-decimal pl-5 my-2">{children}</ol>,
                    li: ({ children }) => <li className="my-1">{children}</li>,
                    strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
                    em: ({ children }) => <em className="italic">{children}</em>,
                    code: ({ children }) => (
                      <code className="px-1 py-0.5 rounded bg-black/5 dark:bg-white/10">
                        {children}
                      </code>
                    ),
                    pre: ({ children }) => (
                      <pre className="p-3 rounded-lg overflow-x-auto bg-black/5 dark:bg-white/10">
                        {children}
                      </pre>
                    ),
                  }}
                >
                  {md}
                </ReactMarkdown>
              </div>
            </>
          )}
        </div>

        {/* References */}
        {message.references && message.references.length > 0 && (
          <Collapsible open={referencesOpen} onOpenChange={setReferencesOpen}>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-1 h-7 text-xs">
                {referencesOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                {message.references.length} {message.references.length === 1 ? 'reference' : 'references'}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-1 mt-1">
              {message.references.map((ref, index) => (
                <Badge key={index} variant="outline" className="text-xs">
                  {ref}
                </Badge>
              ))}
            </CollapsibleContent>
          </Collapsible>
        )}

        {/* Actions */}
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" className="h-7 gap-1" onClick={handleCopy}>
            {copied ? (
              <>
                <Check className="h-3 w-3" />
                <span className="text-xs">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span className="text-xs">Copy</span>
              </>
            )}
          </Button>

          {!isUser && (
            <>
              <Button
                variant="ghost"
                size="sm"
                className={`h-7 gap-1 ${
                  feedback === 'helpful' ? 'bg-green-100 text-green-600 dark:bg-green-900/20' : ''
                }`}
                onClick={() => handleFeedbackClick('helpful')}
              >
                <ThumbsUp className="h-3 w-3" />
                <span className="text-xs">Helpful</span>
              </Button>

              <Button
                variant="ghost"
                size="sm"
                className={`h-7 gap-1 ${
                  feedback === 'not_helpful' ? 'bg-red-100 text-red-600 dark:bg-red-900/20' : ''
                }`}
                onClick={() => handleFeedbackClick('not_helpful')}
              >
                <ThumbsDown className="h-3 w-3" />
                <span className="text-xs">Not helpful</span>
              </Button>
            </>
          )}
        </div>

        {/* Feedback Area */}
        {!isUser && showFeedbackArea && feedbackType && (
          <div className="w-full mt-2 bg-gray-50 dark:bg-gray-800/50 rounded-lg p-4 border border-gray-200 dark:border-gray-700">
            <div className="flex items-start justify-between mb-4">
              <h4 className="text-sm font-medium text-gray-900 dark:text-gray-100">Tell us more:</h4>
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={handleFeedbackClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex flex-wrap gap-2 mb-4">
              {FEEDBACK_TAGS[feedbackType].map((tag) => (
                <Button
                  key={tag}
                  variant={selectedTags.includes(tag) ? 'default' : 'outline'}
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => handleTagToggle(tag)}
                >
                  {tag}
                </Button>
              ))}
            </div>

            <Textarea
              className="min-h-[60px] mb-4 bg-white dark:bg-gray-900"
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder="Additional feedback (optional)..."
            />

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={handleFeedbackClose} disabled={submitting}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleFeedbackSubmit}
                disabled={submitting || (selectedTags.length === 0 && !feedbackText.trim())}
              >
                {submitting ? 'Submitting…' : 'Submit'}
              </Button>
            </div>
          </div>
        )}
      </div>

      {isUser && !showSenderInfo && (
        <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
          <span className="text-sm">👤</span>
        </div>
      )}
    </div>
  );
}
