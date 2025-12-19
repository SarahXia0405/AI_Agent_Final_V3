import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { LeftSidebar } from './components/LeftSidebar';
import { ChatArea } from './components/ChatArea';
import { RightPanel } from './components/RightPanel';
import { FloatingActionButtons } from './components/FloatingActionButtons';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './components/ui/button';
import { Toaster } from './components/ui/sonner';
import { toast } from 'sonner';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  references?: string[]; // rendered strings for UI
  sender?: GroupMember; // for group chat
}

export interface User {
  name: string;
  email: string;
  userId: string; // used by backend session
}

export interface GroupMember {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  isAI?: boolean;
}

export type SpaceType = 'individual' | 'group';

// UI file types -> backend doc_type mapping in upload
export type FileType = 'syllabus' | 'lecture-slides' | 'literature-review' | 'other';

export interface UploadedFile {
  file: File;
  type: FileType;
}

export type LearningMode = 'concept' | 'socratic' | 'exam' | 'assignment' | 'summary';
export type Language = 'auto' | 'en' | 'zh';

function App() {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('theme');
    return saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
  });

  const [user, setUser] = useState<User | null>(null);

  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content:
        "Hi! I'm Clare, your AI teaching assistant for Module 10 – Responsible AI. Ask me anything about the course, or upload documents to get started.",
      timestamp: new Date(),
    },
  ]);

  const [learningMode, setLearningMode] = useState<LearningMode>('concept');
  const [language, setLanguage] = useState<Language>('auto');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);

  // MemoryLine expects 0-100-ish number; your backend returns progress_pct 0..1
  const [memoryProgress, setMemoryProgress] = useState(36);

  const [leftSidebarOpen, setLeftSidebarOpen] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [rightPanelVisible, setRightPanelVisible] = useState(true);

  const [spaceType, setSpaceType] = useState<SpaceType>('individual');

  const [exportResult, setExportResult] = useState('');
  const [resultType, setResultType] = useState<'export' | 'quiz' | 'summary' | null>(null);

  const [isTyping, setIsTyping] = useState(false);

  // Mock group members (UI only)
  const [groupMembers] = useState<GroupMember[]>([
    { id: 'clare', name: 'Clare AI', email: 'clare@ai.assistant', isAI: true },
    { id: '1', name: 'Sarah Johnson', email: 'sarah.j@university.edu' },
    { id: '2', name: 'Michael Chen', email: 'michael.c@university.edu' },
    { id: '3', name: 'Emma Williams', email: 'emma.w@university.edu' },
  ]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
    localStorage.setItem('theme', isDarkMode ? 'dark' : 'light');
  }, [isDarkMode]);

  // ---------- helpers ----------
  const mapLanguageToBackend = (lang: Language) => {
    if (lang === 'en') return 'English';
    if (lang === 'zh') return 'Chinese';
    return 'Auto';
  };

  const mapFileTypeToDocType = (t: FileType) => {
    switch (t) {
      case 'syllabus':
        return 'Syllabus';
      case 'lecture-slides':
        return 'Lecture Slides';
      case 'literature-review':
        return 'Literature Review / Paper';
      default:
        return 'Other';
    }
  };

  const normalizeRefs = (refs: any): string[] => {
    if (!Array.isArray(refs)) return [];
    return refs
      .map((r) => {
        const sf = r?.source_file ?? r?.sourceFile ?? '';
        const sec = r?.section ?? '';
        const s = [sf, sec].filter(Boolean).join(' · ');
        return s || '';
      })
      .filter(Boolean);
  };

  const fetchMemoryLine = async (u: User) => {
    try {
      const res = await fetch(`/api/memoryline?user_id=${encodeURIComponent(u.userId)}`);
      if (!res.ok) return;
      const data = await res.json();
      const pct = typeof data?.progress_pct === 'number' ? Math.round(data.progress_pct * 100) : null;
      if (pct !== null) setMemoryProgress(pct);
    } catch {
      // ignore
    }
  };

  // ---------- API actions ----------
  const handleLogin = async (payload: { name: string; email: string }) => {
    const name = payload.name.trim();
    const email = payload.email.trim();

    // Use email as stable userId (simple MVP)
    const userId = email;

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, user_id: userId }),
      });

      if (!res.ok) {
        const txt = await res.text();
        toast.error(`Login failed: ${txt}`);
        return;
      }

      const data = await res.json();
      if (!data?.ok) {
        toast.error('Login failed');
        return;
      }

      const u: User = { name, email, userId };
      setUser(u);
      toast.success(`Welcome, ${name}!`);

      // pull memoryline once after login
      fetchMemoryLine(u);
    } catch (e: any) {
      toast.error(`Login error: ${e?.message ?? 'unknown'}`);
    }
  };

  const handleLogout = () => {
    setUser(null);
    toast.success('Logged out successfully');
  };

  const handleSendMessage = async (content: string) => {
    if (!content.trim() || !user) return;

    // In group mode, add sender info (UI)
    const sender: GroupMember | undefined =
      spaceType === 'group' ? { id: user.email, name: user.name, email: user.email } : undefined;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content,
      timestamp: new Date(),
      sender,
    };

    setMessages((prev) => [...prev, userMessage]);

    // In group mode, only respond if @Clare is mentioned
    const shouldAIRespond = spaceType === 'individual' || content.toLowerCase().includes('@clare');
    if (!shouldAIRespond) return;

    // Optional: strip @clare mention from text to reduce noise
    const cleaned = spaceType === 'group' ? content.replace(/@clare/gi, '').trim() : content;

    setIsTyping(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user.userId,
          message: cleaned,
          learning_mode: learningMode,
          language_preference: mapLanguageToBackend(language),
          doc_type: 'Syllabus', // for now (backend uses uploaded doc_type for parsing; chat can stay Syllabus)
        }),
      });

      if (!res.ok) {
        const txt = await res.text();
        toast.error(`Chat failed: ${txt}`);
        return;
      }

      const data = await res.json();
      const reply = data?.reply ?? '';
      const refs = normalizeRefs(data?.refs);

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: reply || '(No response)',
        timestamp: new Date(),
        references: refs,
        sender: spaceType === 'group' ? groupMembers.find((m) => m.isAI) : undefined,
      };

      setMessages((prev) => [...prev, assistantMessage]);

      // Refresh memoryline after each AI response (cheap + keeps UI alive)
      fetchMemoryLine(user);
    } catch (e: any) {
      toast.error(`Chat error: ${e?.message ?? 'unknown'}`);
    } finally {
      setIsTyping(false);
    }
  };

  const handleFileUpload = async (files: File[]) => {
    if (!user) {
      toast.info('Please log in first');
      return;
    }

    // UI list (keep for display)
    const newFiles: UploadedFile[] = files.map((file) => ({
      file,
      type: 'other' as FileType,
    }));
    setUploadedFiles((prev) => [...prev, ...newFiles]);

    // Upload each file immediately (default doc_type=Other; user can change type later, but MVP OK)
    // If you want “type change triggers re-upload”, we can add next iteration.
    for (const f of files) {
      try {
        const form = new FormData();
        form.append('user_id', user.userId);
        form.append('doc_type', 'Other');
        form.append('file', f);

        const res = await fetch('/api/upload', { method: 'POST', body: form });
        if (!res.ok) {
          const txt = await res.text();
          toast.error(`Upload failed (${f.name}): ${txt}`);
          continue;
        }

        const data = await res.json();
        toast.success(`Uploaded: ${f.name} (+${data?.added_chunks ?? 0} chunks)`);
        fetchMemoryLine(user);
      } catch (e: any) {
        toast.error(`Upload error (${f.name}): ${e?.message ?? 'unknown'}`);
      }
    }
  };

  const handleRemoveFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleFileTypeChange = async (index: number, type: FileType) => {
    setUploadedFiles((prev) =>
      prev.map((file, i) => (i === index ? { ...file, type } : file))
    );

    // MVP behavior: re-upload that file with the selected doc_type so backend can parse correctly.
    // This avoids “I selected Syllabus but backend never saw it.”
    if (!user) return;
    const target = uploadedFiles[index];
    if (!target?.file) return;

    try {
      const form = new FormData();
      form.append('user_id', user.userId);
      form.append('doc_type', mapFileTypeToDocType(type));
      form.append('file', target.file);

      const res = await fetch('/api/upload', { method: 'POST', body: form });
      if (!res.ok) {
        const txt = await res.text();
        toast.error(`Re-upload failed: ${txt}`);
        return;
      }

      const data = await res.json();
      toast.success(`Updated type: ${target.file.name} → ${mapFileTypeToDocType(type)} (+${data?.added_chunks ?? 0})`);
      fetchMemoryLine(user);
    } catch (e: any) {
      toast.error(`Re-upload error: ${e?.message ?? 'unknown'}`);
    }
  };

  const handleClearConversation = () => {
    setMessages([
      {
        id: '1',
        role: 'assistant',
        content:
          "Hi! I'm Clare, your AI teaching assistant for Module 10 – Responsible AI. Ask me anything about the course, or upload documents to get started.",
        timestamp: new Date(),
      },
    ]);
    toast.success('Conversation cleared');
  };

  const handleExport = async () => {
    if (!user) return toast.info('Please log in first');

    try {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user.userId, learning_mode: learningMode }),
      });
      if (!res.ok) {
        const txt = await res.text();
        toast.error(`Export failed: ${txt}`);
        return;
      }
      const data = await res.json();
      setExportResult(data?.markdown ?? '');
      setResultType('export');
      toast.success('Conversation exported!');
    } catch (e: any) {
      toast.error(`Export error: ${e?.message ?? 'unknown'}`);
    }
  };

  const handleSummary = async () => {
    if (!user) return toast.info('Please log in first');

    try {
      const res = await fetch('/api/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user.userId,
          learning_mode: learningMode,
          language_preference: mapLanguageToBackend(language),
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        toast.error(`Summary failed: ${txt}`);
        return;
      }
      const data = await res.json();
      setExportResult(data?.markdown ?? '');
      setResultType('summary');
      toast.success('Summary generated!');
    } catch (e: any) {
      toast.error(`Summary error: ${e?.message ?? 'unknown'}`);
    }
  };

  // You的后端目前没提供 /api/quiz，这里先保持“前端生成文案”占位；
  // 下一步如果你要真实 quiz，我们加 /api/quiz endpoint 即可。
  const handleQuiz = async () => {
    const quiz = `# Micro-Quiz (MVP)
We can wire this to a real /api/quiz endpoint next.

Try asking Clare in Exam Prep mode to generate quiz questions from your uploaded docs.`;
    setExportResult(quiz);
    setResultType('quiz');
    toast.success('Quiz generated!');
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Toaster />
      <Header
        user={user}
        onMenuClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
        onUserClick={() => setRightPanelOpen(!rightPanelOpen)}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
      />

      <div className="flex-1 flex overflow-hidden">
        {/* Mobile Sidebar Toggle - Left */}
        {leftSidebarOpen && (
          <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setLeftSidebarOpen(false)} />
        )}

        {/* Left Sidebar */}
        <aside
          className={`
            fixed lg:static inset-y-0 left-0 z-50
            w-80 bg-card border-r border-border
            transform transition-transform duration-300 ease-in-out
            ${leftSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
            lg:translate-x-0
            flex flex-col
            mt-16 lg:mt-0
          `}
        >
          <div className="lg:hidden p-4 border-b border-border flex justify-between items-center">
            <h3>Settings & Guide</h3>
            <Button variant="ghost" size="icon" onClick={() => setLeftSidebarOpen(false)}>
              <X className="h-5 w-5" />
            </Button>
          </div>

          <LeftSidebar
            learningMode={learningMode}
            language={language}
            onLearningModeChange={setLearningMode}
            onLanguageChange={setLanguage}
            spaceType={spaceType}
            onSpaceTypeChange={setSpaceType}
            groupMembers={groupMembers}
          />
        </aside>

        {/* Main Chat Area */}
        <main className="flex-1 flex flex-col min-w-0">
          <ChatArea
            messages={messages}
            onSendMessage={handleSendMessage}
            uploadedFiles={uploadedFiles}
            onFileUpload={handleFileUpload}
            onRemoveFile={handleRemoveFile}
            onFileTypeChange={handleFileTypeChange}
            memoryProgress={memoryProgress}
            isLoggedIn={!!user}
            learningMode={learningMode}
            onClearConversation={handleClearConversation}
            onLearningModeChange={setLearningMode}
            spaceType={spaceType}
            isTyping={isTyping}
          />
        </main>

        {/* Mobile Sidebar Toggle - Right */}
        {rightPanelOpen && (
          <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setRightPanelOpen(false)} />
        )}

        {/* Right Panel */}
        {rightPanelVisible && (
          <aside
            className={`
              fixed lg:static inset-y-0 right-0 z-50
              w-80 bg-card border-l border-border
              transform transition-transform duration-300 ease-in-out
              ${rightPanelOpen ? 'translate-x-0' : 'translate-x-full'}
              lg:translate-x-0
              flex flex-col
              mt-16 lg:mt-0
            `}
          >
            <div className="lg:hidden p-4 border-b border-border flex justify-between items-center">
              <h3>Account & Actions</h3>
              <Button variant="ghost" size="icon" onClick={() => setRightPanelOpen(false)}>
                <X className="h-5 w-5" />
              </Button>
            </div>

            <RightPanel
              user={user}
              onLogin={handleLogin}
              onLogout={handleLogout}
              isLoggedIn={!!user}
              onClose={() => setRightPanelVisible(false)}
              exportResult={exportResult}
              setExportResult={setExportResult}
              resultType={resultType}
              setResultType={setResultType}
            />
          </aside>
        )}

        {/* Toggle Right Panel Button - Desktop only */}
        <Button
          variant="outline"
          size="icon"
          onClick={() => setRightPanelVisible(!rightPanelVisible)}
          className={`hidden lg:flex fixed top-20 z-[70] h-8 w-5 shadow-lg transition-all rounded-l-full rounded-r-none border-r-0 ${
            rightPanelVisible ? 'right-[320px]' : 'right-0'
          }`}
          title={rightPanelVisible ? 'Close panel' : 'Open panel'}
        >
          {rightPanelVisible ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
        </Button>

        {/* Floating Action Buttons - Desktop only, when panel is closed */}
        {!rightPanelVisible && (
          <FloatingActionButtons
            user={user}
            isLoggedIn={!!user}
            onOpenPanel={() => setRightPanelVisible(true)}
            onExport={handleExport}
            onQuiz={handleQuiz}
            onSummary={handleSummary}
          />
        )}
      </div>
    </div>
  );
}

export default App;
