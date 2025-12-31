// web/src/components/sidebar/LeftSidebar.tsx
import React, { useEffect, useMemo, useState } from "react";
import { Separator } from "../ui/separator";

import { SavedChatSection } from "./SavedChatSection";

import type {
  SavedChat,
  Workspace,
  LearningMode,
  Language,
  SpaceType,
  GroupMember,
  User,
  SavedItem,
} from "../../App";

import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Pencil, Check, X } from "lucide-react";

type Props = {
  learningMode: LearningMode;
  language: Language;
  onLearningModeChange: (m: LearningMode) => void;
  onLanguageChange: (l: Language) => void;

  spaceType: SpaceType;
  groupMembers: GroupMember[];

  user: User | null;
  onLogin: (u: any) => void;
  onLogout: () => void;
  isLoggedIn: boolean;

  onEditProfile: () => void;

  savedItems: SavedItem[];
  recentlySavedId: string | null;
  onUnsave: (id: string) => void;
  onSave: (
    content: string,
    type: "export" | "quiz" | "summary",
    saveAsChat?: boolean,
    format?: "pdf" | "text",
    workspaceId?: string
  ) => void;

  savedChats: SavedChat[];
  onLoadChat: (chat: SavedChat) => void;
  onDeleteSavedChat: (id: string) => void;
  onRenameSavedChat: (id: string, newTitle: string) => void;

  currentWorkspaceId: string;
  workspaces: Workspace[];

  selectedCourse: string;
  availableCourses: any[];
};

function getDisplayName(u: User | null) {
  const anyU = u as any;
  return (
    anyU?.name ||
    anyU?.fullName ||
    anyU?.username ||
    anyU?.email?.split?.("@")?.[0] ||
    "there"
  );
}

function getCourseDisplayName(selectedCourse: string, availableCourses: any[]) {
  if (!selectedCourse) return "—";
  const hit =
    availableCourses?.find?.(
      (c: any) =>
        c?.id === selectedCourse ||
        c?.courseId === selectedCourse ||
        c?.slug === selectedCourse ||
        c?.name === selectedCourse ||
        c?.title === selectedCourse
    ) || null;

  return hit?.name || hit?.title || String(selectedCourse);
}

function pickField(obj: any, keys: string[]) {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return v;
  }
  return undefined;
}

export function LeftSidebar(props: Props) {
  const {
    isLoggedIn,
    user,
    groupMembers,
    savedChats,
    onLoadChat,
    onDeleteSavedChat,
    onRenameSavedChat,
    currentWorkspaceId,
    workspaces,
    selectedCourse,
    availableCourses,
  } = props;

  const currentWorkspace = useMemo(
    () => workspaces.find((w) => (w as any)?.id === currentWorkspaceId) as any,
    [workspaces, currentWorkspaceId]
  );

  // ---------- Group Name (editable, local persisted) ----------
  const groupNameStorageKey = useMemo(
    () => `clare_group_name__${currentWorkspaceId}`,
    [currentWorkspaceId]
  );

  const defaultGroupName =
    pickField(currentWorkspace, ["groupName", "group_title", "group_title_name"]) ||
    pickField(currentWorkspace, ["name", "title"]) ||
    "My Group";

  const [groupName, setGroupName] = useState<string>(defaultGroupName);
  const [isEditingGroupName, setIsEditingGroupName] = useState(false);
  const [draftGroupName, setDraftGroupName] = useState<string>(defaultGroupName);

  useEffect(() => {
    // load from storage first
    const stored = typeof window !== "undefined" ? window.localStorage.getItem(groupNameStorageKey) : null;
    const name = stored && stored.trim() ? stored : defaultGroupName;

    setGroupName(name);
    setDraftGroupName(name);
    setIsEditingGroupName(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupNameStorageKey, defaultGroupName]);

  const saveGroupName = () => {
    const next = (draftGroupName || "").trim() || "My Group";
    setGroupName(next);
    setDraftGroupName(next);
    setIsEditingGroupName(false);
    try {
      window.localStorage.setItem(groupNameStorageKey, next);
    } catch {
      // ignore
    }
  };

  const cancelGroupName = () => {
    setDraftGroupName(groupName);
    setIsEditingGroupName(false);
  };

  // ---------- Group # / Instructor / TA (best-effort from workspace) ----------
  const groupNumber =
    pickField(currentWorkspace, ["groupNumber", "groupNo", "groupIndex", "group_id", "groupId"]) ?? "—";

  const instructor =
    pickField(currentWorkspace, ["instructor", "teacher", "professor", "instructorName", "teacherName"]) ?? "";

  const ta =
    pickField(currentWorkspace, ["ta", "TA", "teachingAssistant", "assistant", "taName"]) ?? "";

  const courseName = useMemo(
    () => getCourseDisplayName(selectedCourse, availableCourses),
    [selectedCourse, availableCourses]
  );

  const displayName = useMemo(() => getDisplayName(user), [user]);

  return (
    <div className="h-full w-full flex flex-col min-h-0">
      {/* ---------- TOP (non-scroll) ---------- */}
      <div className="flex-shrink-0 px-4 pt-4 pb-3 space-y-3">
        {/* Welcome */}
        <div className="text-[13px] text-muted-foreground">Welcome,</div>
        <div className="text-[16px] font-semibold leading-tight">{displayName}!</div>

        <Separator className="bg-[#ECECF1]" />

        {/* Class Name */}
        <div className="space-y-1">
          <div className="text-[12px] text-muted-foreground">Class</div>
          <div className="text-[14px] font-medium leading-snug">{courseName}</div>
        </div>

        {/* Group # */}
        <div className="space-y-1">
          <div className="text-[12px] text-muted-foreground">Group #</div>
          <div className="text-[14px] font-medium">{String(groupNumber)}</div>
        </div>

        {/* Group Name (editable) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[12px] text-muted-foreground">Group Name</div>

            {!isEditingGroupName ? (
              <button
                type="button"
                className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground"
                onClick={() => setIsEditingGroupName(true)}
                aria-label="Edit group name"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={saveGroupName}
                  aria-label="Save group name"
                >
                  <Check className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={cancelGroupName}
                  aria-label="Cancel edit group name"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            )}
          </div>

          {!isEditingGroupName ? (
            <div className="text-[14px] font-medium leading-snug">{groupName}</div>
          ) : (
            <Input
              value={draftGroupName}
              onChange={(e) => setDraftGroupName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveGroupName();
                if (e.key === "Escape") cancelGroupName();
              }}
              className="h-8"
              autoFocus
            />
          )}
        </div>

        {/* Group Members */}
        <div className="space-y-2">
          <div className="text-[12px] text-muted-foreground">Group members</div>
          <div className="space-y-1">
            {(groupMembers || []).length === 0 ? (
              <div className="text-[12px] text-muted-foreground">—</div>
            ) : (
              groupMembers.map((m: any) => {
                const name = m?.name || m?.fullName || m?.username || m?.email || "Member";
                return (
                  <div key={m?.id || name} className="text-[13px] leading-snug">
                    {name}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <Separator className="flex-shrink-0 bg-[#ECECF1]" />

      {/* ---------- MIDDLE (only scroll area) ---------- */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <div className="h-full min-h-0 panelScroll px-2 py-2">
          <SavedChatSection
            isLoggedIn={isLoggedIn}
            savedChats={savedChats}
            onLoadChat={onLoadChat}
            onDeleteSavedChat={onDeleteSavedChat}
            onRenameSavedChat={onRenameSavedChat}
          />
        </div>
      </div>

      {/* ---------- BOTTOM (fixed, non-scroll) ---------- */}
      {(String(instructor || "").trim() || String(ta || "").trim()) ? (
        <>
          <Separator className="flex-shrink-0 bg-[#ECECF1]" />
          <div className="flex-shrink-0 px-4 py-3 space-y-2">
            {String(instructor || "").trim() ? (
              <div className="space-y-1">
                <div className="text-[12px] text-muted-foreground">Instructor</div>
                <div className="text-[13px]">{String(instructor)}</div>
              </div>
            ) : null}

            {String(ta || "").trim() ? (
              <div className="space-y-1">
                <div className="text-[12px] text-muted-foreground">TA</div>
                <div className="text-[13px]">{String(ta)}</div>
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
