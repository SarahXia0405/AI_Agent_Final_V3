// web/src/components/ChatArea.tsx
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { Send, ArrowDown, Trash2, Share2 } from 'lucide-react';
import { Message } from './Message';
import { FileUploadArea } from './FileUploadArea';
import type { Message as MessageType, LearningMode, UploadedFile, FileType, SpaceType } from '../App';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import clareAvatar from '../assets/dfe44dab3ad8cd93953eac4a3e68bd1a5f999653.png';

import type { User as ApiUser } from '../lib/api';

interface ChatAreaProps {
  user?: ApiUser | null;

  messages: MessageType[];
  onSendMessage: (content: string) => void;
  uploadedFiles: UploadedFile[];
  onFileUpload: (files: File[]) => void;
  onRemoveFile: (index: number) => void;
  onFileTypeChange: (index: number, type: FileType) => void;
  memoryProgress: number;
  isLoggedIn: boolean;
  learningMode: LearningMode;
  onClearConversation: () => void;
  onLearningModeChange: (mode: LearningMode) => void;
  spaceType: SpaceType;
}

const BOTTOM_THRESHOLD_PX = 120;

export function ChatArea({
  user = null,
  messages,
  onSendMessage,
  uploadedFiles,
  onFileUpload,
  onRemoveFile,
  onFileTypeChange,
  memoryProgress,
  isLoggedIn,
  learningMode,
  onClearConversation,
  onLearningModeChange,
  spaceType,
}: ChatAreaProps) {
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showScrollButton, setShowScrollButton] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Track whether user is "near bottom" so new messages don't yank them away while reading history
  const isNearBottomRef = useRef(true);

  const scrollToBottom = (behavior: ScrollBehavior = 'auto') => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const top = Math.max(0, container.scrollHeight - container.clientHeight);

    if (behavior === 'smooth') {
      container.scrollTo({ top, behavior: 'smooth' });
    } else {
      // "auto"/instant: set directly avoids scrollIntoView affecting outer containers
      container.scrollTop = top;
    }
  };

  // Update showScrollButton + isNearBottom on scroll
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = container;
      const distanceToBottom = scrollHeight - scrollTop - clientHeight;

      const nearBottom = distanceToBottom <= BOTTOM_THRESHOLD_PX;
      isNearBottomRef.current = nearBottom;
      setShowScrollButton(!nearBottom);
    };

    // init
    handleScroll();

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, []);

  // Auto-scroll only if user is already near bottom
  useEffect(() => {
    if (!isNearBottomRef.current) return;
    requestAnimationFrame(() => scrollToBottom('auto'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !isLoggedIn) return;

    onSendMessage(input);
    setInput('');

    setIsTyping(true);
    setTimeout(() => setIsTyping(false), 1500);

    // user just sent: treat as intent to stay at bottom
    isNearBottomRef.current = true;

    // allow DOM update then jump
    requestAnimationFrame(() => scrollToBottom('auto'));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as any);
    }
  };

  const modeLabels: Record<LearningMode, string> = useMemo(
    () => ({
      concept: 'Concept Explainer',
      socratic: 'Socratic Tutor',
      exam: 'Exam Prep',
      assignment: 'Assignment Helper',
      summary: 'Quick Summary',
    }),
    []
  );

  const handleClearClick = () => {
    if (messages.length <= 1) {
      toast.info('No conversation to clear');
      return;
    }
    if (window.confirm('Are you sure you want to clear the conversation? This cannot be undone.')) {
      onClearConversation();
      toast.success('Conversation cleared');

      isNearBottomRef.current = true;
      requestAnimationFrame(() => scrollToBottom('auto'));
    }
  };

  const handleShareClick = () => {
    if (messages.length <= 1) {
      toast.info('No conversation to share');
      return;
    }
    const conversationText = messages
      .map((msg) => `${msg.role === 'user' ? (msg.sender?.name ?? 'You') : 'Clare'}: ${msg.content}`)
      .join('\n\n');

    navigator.clipboard
      .writeText(conversationText)
      .then(() => toast.success('Conversation copied to clipboard!'))
      .catch(() => toast.error('Failed to copy conversation'));
  };

  const getPrevUserText = (i: number) => {
    for (let j = i - 1; j >= 0; j--) {
      if (messages[j]?.role === 'user') return messages[j].content || '';
    }
    return '';
  };

  return (
    // ✅ 用 flex-1 代替 h-full：更稳拿到父级高度，确保内部滚动生效
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Top: messages + composer */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden border-b-2 border-border relative">
        {/* Top floating actions */}
        {messages.length > 1 && (
          <div className="absolute top-4 right-12 z-20 flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleShareClick}
              disabled={!isLoggedIn}
              className="gap-2 bg-background/95 backdrop-blur-sm shadow-sm hover:shadow-md transition-all group"
              type="button"
            >
              <Share2 className="h-4 w-4" />
              <span className="hidden group-hover:inline">Share</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClearClick}
              disabled={!isLoggedIn}
              className="gap-2 bg-background/95 backdrop-blur-sm shadow-sm hover:shadow-md transition-all group"
              type="button"
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden group-hover:inline">Clear</span>
            </Button>
          </div>
        )}

        {/* ✅ The ONLY scroll container */}
        <div
          ref={scrollContainerRef}
          className={[
            'flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-6',
            'touch-pan-y',
          ].join(' ')}
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="max-w-4xl mx-auto space-y-6">
            {messages.map((message, idx) => (
              <Message
                key={message.id}
                message={message}
                showSenderInfo={spaceType === 'group'}
                user={user ?? null}
                learningMode={learningMode}
                docType={'Syllabus'}
                getContextUserText={() => getPrevUserText(idx)}
              />
            ))}

            {isTyping && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full overflow-hidden bg-white flex items-center justify-center flex-shrink-0">
                  <img src={clareAvatar} alt="Clare" className="w-full h-full object-cover" />
                </div>
                <div className="bg-muted rounded-2xl px-4 py-3">
                  <div className="flex gap-1">
                    <div
                      className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce"
                      style={{ animationDelay: '0ms' }}
                    />
                    <div
                      className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce"
                      style={{ animationDelay: '150ms' }}
                    />
                    <div
                      className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce"
                      style={{ animationDelay: '300ms' }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Scroll-to-bottom button */}
        {showScrollButton && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20">
            <Button
              variant="secondary"
              size="icon"
              className="rounded-full shadow-lg hover:shadow-xl transition-shadow bg-background"
              onClick={() => {
                isNearBottomRef.current = true;
                scrollToBottom('smooth');
              }}
              type="button"
            >
              <ArrowDown className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Composer (shrink-0, not absolute) */}
        <div className="shrink-0 border-t border-border bg-background/95 backdrop-blur-sm">
          <div className="max-w-4xl mx-auto px-4 py-4">
            <form onSubmit={handleSubmit}>
              <div className="relative">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="absolute bottom-3 left-2 gap-1.5 h-8 px-2 text-xs z-10 hover:bg-muted/50"
                      disabled={!isLoggedIn}
                      type="button"
                    >
                      <span>{modeLabels[learningMode]}</span>
                      <svg
                        className="h-3 w-3 opacity-50"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </Button>
                  </DropdownMenuTrigger>

                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuItem
                      onClick={() => onLearningModeChange('concept')}
                      className={learningMode === 'concept' ? 'bg-accent' : ''}
                    >
                      <div className="flex flex-col">
                        <span className="font-medium">Concept Explainer</span>
                        <span className="text-xs text-muted-foreground">
                          Get detailed explanations of concepts
                        </span>
                      </div>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => onLearningModeChange('socratic')}
                      className={learningMode === 'socratic' ? 'bg-accent' : ''}
                    >
                      <div className="flex flex-col">
                        <span className="font-medium">Socratic Tutor</span>
                        <span className="text-xs text-muted-foreground">
                          Learn through guided questions
                        </span>
                      </div>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => onLearningModeChange('exam')}
                      className={learningMode === 'exam' ? 'bg-accent' : ''}
                    >
                      <div className="flex flex-col">
                        <span className="font-medium">Exam Prep</span>
                        <span className="text-xs text-muted-foreground">
                          Practice with quiz questions
                        </span>
                      </div>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => onLearningModeChange('assignment')}
                      className={learningMode === 'assignment' ? 'bg-accent' : ''}
                    >
                      <div className="flex flex-col">
                        <span className="font-medium">Assignment Helper</span>
                        <span className="text-xs text-muted-foreground">
                          Get help with assignments
                        </span>
                      </div>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() => onLearningModeChange('summary')}
                      className={learningMode === 'summary' ? 'bg-accent' : ''}
                    >
                      <div className="flex flex-col">
                        <span className="font-medium">Quick Summary</span>
                        <span className="text-xs text-muted-foreground">
                          Get concise summaries
                        </span>
                      </div>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    isLoggedIn
                      ? spaceType === 'group'
                        ? 'Type a message... (mention @Clare to get AI assistance)'
                        : 'Ask Clare anything about the course...'
                      : 'Please log in on the right to start chatting...'
                  }
                  disabled={!isLoggedIn}
                  className="min-h-[80px] pl-4 pr-12 resize-none bg-background border-2 border-border"
                />

                <Button
                  type="submit"
                  size="icon"
                  disabled={!input.trim() || !isLoggedIn}
                  className="absolute bottom-2 right-2 rounded-full"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Bottom: upload area (fixed) */}
      <div className="shrink-0 bg-card">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <FileUploadArea
            uploadedFiles={uploadedFiles}
            onFileUpload={onFileUpload}
            onRemoveFile={onRemoveFile}
            onFileTypeChange={onFileTypeChange}
            disabled={!isLoggedIn}
          />
        </div>
      </div>
    </div>
  );
}
