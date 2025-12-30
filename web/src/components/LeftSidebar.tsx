// web/src/components/LeftSidebar.tsx
import React, { useMemo, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Separator } from "./ui/separator";
import { Bookmark, Trash2, Edit2, Check, X as XIcon } from "lucide-react";
import type { SavedChat } from "../App";

type Props = {
  // existing
  savedChats: SavedChat[];
  currentSavedChatId?: string | null;

  onLoadSavedChat?: (chatId: string) => void;
  onDeleteSavedChat?: (chatId: string) => void;

  // ✅ NEW
  onRenameSavedChat?: (chatId: string, title: string) => void;

  // optional: you may already have these
  className?: string;
};

function formatSavedChatTitle(chat: SavedChat) {
  // ✅ preferred user-defined title
  const anyChat = chat as any;
  const t = (anyChat?.title ?? anyChat?.name ?? "").toString().trim();
  if (t) return t;

  // fallback: keep your old naming style
  const mode = (chat as any)?.chatMode ? String((chat as any).chatMode) : "Ask";
  const ts =
    (chat as any)?.savedAt ||
    (chat as any)?.timestamp ||
    (chat as any)?.createdAt ||
    (chat as any)?.time ||
    null;

  // attempt to print a nice date if it exists
  try {
    if (ts) {
      const d = typeof ts === "string" || typeof ts === "number" ? new Date(ts) : ts;
      const dateStr = d.toLocaleDateString();
      return `Chat - ${mode} - ${dateStr}`;
    }
  } catch {
    // ignore
  }

  return `Chat - ${mode}`;
}

function formatSavedChatSub(chat: SavedChat) {
  const ts =
    (chat as any)?.savedAt ||
    (chat as any)?.timestamp ||
    (chat as any)?.createdAt ||
    (chat as any)?.time ||
    null;

  if (!ts) return "";

  try {
    const d = typeof ts === "string" || typeof ts === "number" ? new Date(ts) : ts;
    return d.toLocaleString();
  } catch {
    return String(ts);
  }
}

export function LeftSidebar({
  savedChats,
  currentSavedChatId,
  onLoadSavedChat,
  onDeleteSavedChat,
  onRenameSavedChat,
  className,
}: Props) {
  // rename state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState<string>("");

  const sortedChats = useMemo(() => {
    // newest first
    return [...savedChats].sort((a: any, b: any) => {
      const ta = new Date(a.savedAt || a.timestamp || a.createdAt || 0).getTime();
      const tb = new Date(b.savedAt || b.timestamp || b.createdAt || 0).getTime();
      return tb - ta;
    });
  }, [savedChats]);

  const startRename = (chat: SavedChat) => {
    const id = (chat as any).id as string;
    setEditingId(id);

    const anyChat = chat as any;
    const existing = (anyChat?.title ?? anyChat?.name ?? "").toString();
    setDraftTitle(existing || formatSavedChatTitle(chat));
  };

  const cancelRename = () => {
    setEditingId(null);
    setDraftTitle("");
  };

  const commitRename = (chatId: string) => {
    const next = draftTitle.trim();
    if (!next) return;

    onRenameSavedChat?.(chatId, next);
    setEditingId(null);
    setDraftTitle("");
  };

  return (
    <aside className={className ?? "h-full w-full"}>
      <div className="px-4 pt-4 pb-3 flex items-center gap-2">
        <Bookmark className="h-4 w-4" />
        <h3 className="font-semibold">Saved Chat</h3>
      </div>

      <div className="px-4">
        <Separator />
      </div>

      <div className="px-4 py-3 space-y-3">
        {sortedChats.length === 0 ? (
          <div className="text-sm text-muted-foreground">No saved chats yet.</div>
        ) : (
          sortedChats.map((chat) => {
            const id = (chat as any).id as string;
            const title = formatSavedChatTitle(chat);
            const sub = formatSavedChatSub(chat);
            const isActive = currentSavedChatId ? currentSavedChatId === id : false;
            const isEditing = editingId === id;

            return (
              <div
                key={id}
                className={`rounded-xl border bg-card px-4 py-3 ${
                  isActive ? "border-primary/40" : "border-border"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  {/* left: title + time */}
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="space-y-2">
                        <Input
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          className="h-9"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              commitRename(id);
                            }
                            if (e.key === "Escape") {
                              e.preventDefault();
                              cancelRename();
                            }
                          }}
                        />
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            className="h-8 px-2"
                            onClick={() => commitRename(id)}
                            disabled={!draftTitle.trim()}
                            title="Save"
                          >
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 px-2"
                            onClick={cancelRename}
                            title="Cancel"
                          >
                            <XIcon className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="text-left w-full"
                          onClick={() => onLoadSavedChat?.(id)}
                          title="Open saved chat"
                        >
                          <div className="font-semibold truncate">{title}</div>
                          {sub ? <div className="text-xs text-muted-foreground mt-1">{sub}</div> : null}
                        </button>
                      </>
                    )}
                  </div>

                  {/* right: edit + delete */}
                  {!isEditing && (
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {/* ✅ NEW: rename pen icon */}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          startRename(chat);
                        }}
                        title="Rename"
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onDeleteSavedChat?.(id);
                        }}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
