// web/src/components/ChatArea.tsx
import React, { useEffect, useRef } from "react";
// ...你的其他 imports

export function ChatArea(props: any) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // 可选：每次新消息自动滚到底部
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [props.messages?.length]);

  return (
    // ✅ ChatArea 自己要“撑满父容器”且不把页面撑高
    <section className="h-full min-h-0 flex flex-col overflow-hidden">
      {/* 你原本顶部的任何东西：模式选择、提示条、工具条等 */}
      {/* <YourTopBar /> */}

      {/* ✅ 关键：消息列表必须是 flex-1 + min-h-0 + overflow-y-auto */}
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">
        {/* 你原本渲染 message list 的地方 */}
        {props.messages?.map((m: any) => (
          <div key={m.id}>
            {/* 你原本的 Message 组件 */}
            {/* <Message ... /> */}
          </div>
        ))}

        <div ref={bottomRef} />
      </div>

      {/* ✅ 输入框区域：固定在底部，不滚动 */}
      <div className="shrink-0 border-t border-border bg-background px-6 py-4">
        {/* 你原本的输入框组件 */}
        {/* <Composer ... /> */}
      </div>
    </section>
  );
}
