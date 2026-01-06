// web/src/components/Onboarding.tsx
import React, { useEffect, useMemo, useState } from "react";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { toast } from "sonner";
import type { User } from "../App";

type InitStatus = "idle" | "checking" | "not_needed" | "asking" | "submitting" | "done";

type InitQ = {
  id: string;
  title: string;
  placeholder?: string;
};

const INIT_QUESTIONS: InitQ[] = [
  {
    id: "course_goal",
    title: "What’s the single most important outcome you want from this course?",
    placeholder: "e.g., understand LLM basics, build a project, prep for an exam, apply to work…",
  },
  {
    id: "background",
    title: "What’s your current background (major, job, or anything relevant)?",
    placeholder: "One sentence is totally fine.",
  },
  {
    id: "ai_experience",
    title: "Have you worked with AI/LLMs before? If yes, at what level?",
    placeholder: "e.g., none / used ChatGPT / built small projects / research…",
  },
  {
    id: "python_level",
    title: "How comfortable are you with Python? (Beginner / Intermediate / Advanced)",
    placeholder: "Type one: Beginner / Intermediate / Advanced",
  },
  {
    id: "preferred_format",
    title: "What helps you learn best? (You can list multiple, separated by commas)",
    placeholder: "Step-by-step, examples, visuals, concise answers, Socratic questions…",
  },
  {
    id: "pace",
    title: "What pace do you prefer from me? (Fast / Steady / Very detailed)",
    placeholder: "Type one: Fast / Steady / Very detailed",
  },
  {
    id: "biggest_pain",
    title: "Where do you typically get stuck when learning technical topics?",
    placeholder: "Concepts, tools, task breakdown, math, confidence, time management…",
  },
  {
    id: "support_pref",
    title: "When you’re unsure, how should I support you?",
    placeholder: "Hints first / guided questions / direct answer / ask then answer…",
  },
];

interface OnboardingProps {
  user: User;
  onComplete: (updatedUser: User) => void;
  onSkip: () => void;
}

export function Onboarding({ user, onComplete, onSkip }: OnboardingProps) {
  const [status, setStatus] = useState<InitStatus>("checking");
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [input, setInput] = useState("");
  const [generatedBio, setGeneratedBio] = useState("");

  const currentQ = useMemo(() => INIT_QUESTIONS[step], [step]);

  // 1) Check backend status: do we need init?
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setStatus("checking");
        const r = await fetch(`/api/profile/status?user_id=${encodeURIComponent(user.email)}`);
        if (!r.ok) throw new Error("status check failed");
        const j = await r.json();
        if (cancelled) return;

        if (j?.need_init) {
          setStatus("asking");
          setStep(0);
          setAnswers({});
          setInput("");
          setGeneratedBio("");
        } else {
          setStatus("not_needed");
        }
      } catch {
        // 如果 status 拉取失败：为了不挡 onboarding，默认不需要 init
        if (!cancelled) setStatus("not_needed");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user.email]);

  // 2) If not needed, just complete onboarding immediately (keep existing behavior)
  useEffect(() => {
    if (status !== "not_needed") return;

    // 这里不强行自动完成也可以；但你的 App 逻辑是 onboarding 不完成就进不去主界面
    // 所以 not_needed -> 直接结束 onboarding
    onComplete({ ...user, onboardingCompleted: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const handleSkipBio = async () => {
    // optional: dismiss for 7 days
    try {
      await fetch("/api/profile/dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: user.email, days: 7 }),
      });
    } catch {
      // ignore
    }

    // allow user to continue onboarding anyway
    onComplete({ ...user, onboardingCompleted: true });
  };

  const handleNext = async () => {
    if (status !== "asking") return;

    const text = input.trim();
    if (!text) return;

    const q = INIT_QUESTIONS[step];
    const nextAnswers = { ...answers, [q.id]: text };

    setAnswers(nextAnswers);
    setInput("");

    const nextStep = step + 1;

    if (nextStep < INIT_QUESTIONS.length) {
      setStep(nextStep);
      return;
    }

    // last question -> submit
    setStatus("submitting");
    try {
      const r = await fetch("/api/profile/init_submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: user.email,
          answers: nextAnswers,
          language_preference: "English",
        }),
      });

      if (!r.ok) throw new Error("init_submit failed");
      const j = await r.json();

      const bio = (j?.bio || "").toString();
      setGeneratedBio(bio);
      setStatus("done");

      // finish onboarding, and persist bio into user
      onComplete({
        ...user,
        bio,
        onboardingCompleted: true,
      });
    } catch (e: any) {
      toast.error("Sorry — I couldn’t generate your Bio. Please try again.");
      setStatus("asking");
    }
  };

  // If checking/not_needed, we don’t render heavy UI.
  if (status === "checking" || status === "not_needed") {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-background">
        <div className="w-full max-w-lg px-6 py-8 rounded-2xl border bg-card">
          <div className="text-lg font-semibold">Setting up your workspace…</div>
          <div className="text-sm text-muted-foreground mt-2">
            One moment while we prepare your personalized experience.
          </div>
        </div>
      </div>
    );
  }

  // Main onboarding step: Bio questions
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background">
      <div className="w-full max-w-2xl px-6 py-8 rounded-2xl border bg-card">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xl font-semibold">Quick intro to personalize Clare</div>
            <div className="text-sm text-muted-foreground mt-1">
              Answer a few short questions. We’ll summarize them into your Profile Bio and use it only inside this platform.
            </div>
          </div>

          <Button variant="outline" onClick={handleSkipBio} disabled={status === "submitting"}>
            Skip
          </Button>
        </div>

        <div className="mt-6 rounded-xl border bg-muted/30 p-4">
          <div className="text-sm font-medium">{currentQ?.title}</div>
          <div className="text-xs text-muted-foreground mt-1">
            {currentQ?.placeholder || "Type your answer below."}
          </div>
          <div className="text-xs text-muted-foreground mt-2">
            Question {step + 1} of {INIT_QUESTIONS.length}
          </div>

          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your answer here..."
            className="mt-3 min-h-[90px]"
            disabled={status === "submitting"}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleNext();
              }
            }}
          />

          <div className="mt-3 flex justify-end gap-2">
            <Button
              onClick={handleNext}
              disabled={status === "submitting" || !input.trim()}
            >
              {step === INIT_QUESTIONS.length - 1 ? (status === "submitting" ? "Saving…" : "Finish") : "Next"}
            </Button>
          </div>
        </div>

        {status === "submitting" && (
          <div className="mt-4 text-sm text-muted-foreground">
            Generating your Profile Bio…
          </div>
        )}

        {/* In practice, onComplete() already exits onboarding.
            This is just a safety UI fallback if your app keeps it visible. */}
        {status === "done" && generatedBio && (
          <div className="mt-6 rounded-xl border bg-background p-4">
            <div className="text-sm font-medium">Saved to your Profile Bio</div>
            <div className="text-sm text-muted-foreground mt-2 whitespace-pre-wrap">
              {generatedBio}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
