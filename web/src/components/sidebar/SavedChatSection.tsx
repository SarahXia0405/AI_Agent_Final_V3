import React from "react";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { Separator } from "../ui/separator";
import { Bookmark, Trash2 } from "lucide-react";
import type { SavedChat } from "../../App";

export function SavedChatSection({
  isLoggedIn,
  savedChats,
  onLoadChat,
  onDeleteSavedChat,
  onRenameSavedChat,
}: {
  isLoggedIn: boolean;
  savedChats: SavedChat[];
  onLoadChat: (chat: SavedChat) => void;
  onDeleteSavedChat: (id: string) => void;
  onRenameSavedChat?: (id: string, newTitle: string) => void;
}) {
  if (!isLoggedIn) return null;

  return (
    // ✅ NO scrolling here. Scrolling is owned by LeftSidebar's scroll container.
    <div className="w-full">
      {/* header (stays at top of scroll content; LeftSidebar decides if it should be sticky/fixed) */}
      <div className="px-4 py-3">
        <div className="flex items-center gap-2">
          <Bookmark className="h-4 w-4" />
          <div className="font-semibold">Saved Chat</div>
        </div>
      </div>

      <Separator />

      {/* content (normal flow; NO overflow-y-auto) */}
      <div className="px-4 py-4">
        {savedChats.length === 0 ? (
          <Card className="p-8 text-center">
            <div className="text-sm text-muted-foreground">No saved chats yet</div>
            <div className="text-xs text-muted-foreground mt-1">
              Save conversations to view them here
            </div>
          </Card>
        ) : (
          <div className="space-y-2">
            {savedChats.map((chat) => (
              <Card key={chat.id} className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onLoadChat(chat)}
                    className="text-left flex-1"
                  >
                    <div className="text-sm font-medium leading-5">{chat.title}</div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {chat.timestamp.toLocaleString()}
                    </div>
                  </button>

                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => onDeleteSavedChat(chat.id)}
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
