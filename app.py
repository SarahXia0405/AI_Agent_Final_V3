# app.py
from typing import List, Dict, Tuple, Optional
import gradio as gr

from config import (
    DEFAULT_MODEL,
    DEFAULT_COURSE_TOPICS,
    LEARNING_MODES,
    DOC_TYPES,
)
from clare_core import (
    update_weaknesses_from_message,
    update_cognitive_state_from_message,
    render_session_status,
    find_similar_past_question,
    detect_language,
    chat_with_clare,
    export_conversation,
    generate_quiz_from_history,
    get_empty_input_prompt,
    summarize_conversation,
)
from rag_engine import (
    build_rag_chunks_from_file,
    retrieve_relevant_chunks,
)
from syllabus_utils import extract_course_topics_from_file

# ================== Assets ==================
HANBRIDGE_LOGO_PATH = "hanbridge_logo.png"
CLARE_LOGO_PATH = "clare_mascot.png"
# CLARE_RUN_PATH = "Clare_Run.png" 

# ================== CSS ==================
# 增加了一些针对布局微调的 CSS
CUSTOM_CSS = """
#user-guide-panel h2 { font-size: 1rem; margin-bottom: 0.35rem; }
#user-guide-panel h3 { font-size: 0.9rem; margin-bottom: 0.25rem; }
#user-guide-panel p, #user-guide-panel li { font-size: 0.8rem; }
#user-guide-links button {
  background: transparent !important; border: none !important; box-shadow: none !important;
  padding: 2px 0 !important; margin: 1px 0 !important; text-align: left !important;
  color: #004a99 !important; text-decoration: underline; font-size: 0.8rem;
}
#user-guide-links button:hover { color: #002b66 !important; }

/* 调整左侧边栏紧凑度 */
.left-sidebar-group { border: 1px solid #e5e7eb; padding: 10px; border-radius: 8px; }
"""

# ========= Clare User Guide Content (保持原样) =========
USER_GUIDE_SECTIONS = {
    "getting_started": "## Getting started\n\nWelcome to **Clare**...", # (为了节省篇幅，此处省略具体文本，保持你原代码内容即可)
    "mode_definition": "## Mode Definition\n\nClare offers different teaching modes...",
    "how_clare_works": "## How Clare Works\n\nClare combines course context...",
    "memory_line": "## What is Memory Line?\n\nMemory Line is a visualization...",
    "learning_progress": "## Learning Progress Report\n\nThe Learning Progress Report highlights...",
    "how_files": "## How Clare Uses Your Files\n\nYour uploaded syllabus / slides...",
    "micro_quiz": "## Micro-Quiz\n\nThe Micro-Quiz function provides...",
    "summarization": "## Summarization\n\nClare can summarize...",
    "export_conversation": "## Export Conversation\n\nYou can export your chat session...",
    "faq": "## FAQ\n\n**Q: Does Clare give assignment answers?**..."
}

def get_user_guide_section(section_key: str) -> str:
    return USER_GUIDE_SECTIONS.get(section_key, "Section not found.")

# ================== Gradio App ==================

with gr.Blocks(title="Clare – Hanbridge AI Teaching Assistant", css=CUSTOM_CSS) as demo:
    
    # 状态变量
    course_outline_state = gr.State(DEFAULT_COURSE_TOPICS)
    weakness_state = gr.State([])
    cognitive_state_state = gr.State({"confusion": 0, "mastery": 0})
    rag_chunks_state = gr.State([]) 

    # ============ 整体布局：左(1) - 中(3) - 右(1) ============
    with gr.Row():
        
        # ============ [左侧] 控制面板 Sidebar ============
        with gr.Column(scale=1, min_width=200):
            # 1. Reset 按钮 (深色/红色强调)
            clear_btn = gr.Button("Reset Conversation", variant="stop")
            
            gr.Markdown("### Model Settings")
            # 2. 模型与语言
            model_name = gr.Textbox(label="Model", value=DEFAULT_MODEL, lines=1)
            language_preference = gr.Radio(
                choices=["Auto", "English", "简体中文"], 
                value="Auto", 
                label="Language"
            )
            
            # 3. 学习模式 (Learning Mode)
            learning_mode = gr.Radio(
                choices=LEARNING_MODES,
                value="Concept Explainer",
                label="Learning Mode",
                info="Select style"
            )

            # 4. User Guide (折叠菜单)
            with gr.Accordion("User Guide", open=False):
                with gr.Column(elem_id="user-guide-links"):
                    ug_getting_started = gr.Button("Getting started")
                    ug_mode_def = gr.Button("Mode Definition")
                    ug_how_works = gr.Button("How Clare Works")
                    ug_memory_line = gr.Button("What is Memory Line")
                    # ... 可以添加更多 User Guide 按钮
            
            # 5. 系统设置/退出 (底部)
            with gr.Group():
                gr.Button("System Settings", variant="secondary")
                gr.Button("Log Out", variant="secondary")

        # ============ [中间] 主内容区 Center Main ============
        with gr.Column(scale=3):
            
            # 1. Header (Clare & Hanbridge Logos)
            gr.Markdown(
                f"""
                <div style="display:flex;align-items:center;justify-content:space-between; padding-bottom:10px; border-bottom: 2px solid #eee;">
                    <div style="display:flex;align-items:center;gap:15px;">
                        <img src="file/{CLARE_LOGO_PATH}" style="height:60px;">
                        <div>
                            <h1 style="margin:0;font-size:24px;">Clare</h1>
                            <p style="margin:0;font-size:14px;color:#666;">Your Personalized AI Tutor</p>
                            <i style="font-size:12px;color:#888;">Personalized guidance, review, and intelligent reinforcement</i>
                        </div>
                    </div>
                    <img src="file/{HANBRIDGE_LOGO_PATH}" style="height:50px;">
                </div>
                """
            )

            # 2. 上传区与 Memory Line 并排
            with gr.Group():
                with gr.Row():
                    # 左半部分：上传文件
                    with gr.Column(scale=1):
                        syllabus_file = gr.File(
                            label="Upload file (.docx/.pdf/.pptx)",
                            file_types=[".docx", ".pdf", ".pptx"],
                            file_count="single",
                            height=100
                        )
                        doc_type = gr.Dropdown(
                            choices=DOC_TYPES, 
                            value="Syllabus", 
                            label="File type",
                            container=False 
                        )
                    
                    # 右半部分：Memory Line 面板
                    with gr.Column(scale=1):
                        gr.Markdown("**Memory Line** 🧠")
                        # 这里可以用 HTML 模拟一个进度条或 Review 状态
                        session_status = gr.Markdown(
                            value=render_session_status("Concept Explainer", [], {"confusion": 0, "mastery": 0}),
                            elem_id="memory-line-status"
                        )
                        with gr.Row():
                            review_btn = gr.Button("Review Now", size="sm", variant="primary")
                            report_btn = gr.Button("Learning Progress Report ⬇️", size="sm")

            # 3. Chat Interface
            # 为了模仿截图中的 Instructional Text，可以在 Chatbot 上方放提示
            gr.Markdown(
                """
                <div style="background-color:#f9fafb; padding:10px; border-radius:5px; margin-top:10px; font-size:0.9em; color:#555;">
                ✦ <b>Instruction:</b> Use different learning modes to change Clare's teaching style.<br>
                ✦ <b>Example:</b> "Why does context length matter?" or "How does RAG reduce hallucination?"
                </div>
                """
            )

            chatbot = gr.Chatbot(
                label="",
                height=450,
                avatar_images=(None, CLARE_LOGO_PATH),
                show_label=False,
                bubble_full_width=False
            )
            
            user_input = gr.Textbox(
                label="Your Input",
                placeholder="Ask about a concept, your assignment, or let Clare test you...",
                show_label=False,
                container=True,
                autofocus=True
            )

        # ============ [右侧] 功能栏 Right Sidebar ============
        with gr.Column(scale=1, min_width=180):
            gr.Markdown("### Actions")
            
            # 这里的按钮设计为全宽
            export_btn = gr.Button("Export Conversation", size="sm")
            quiz_btn = gr.Button("Let's Try (Micro-Quiz)", size="sm")
            summary_btn = gr.Button("Summarization", size="sm")
            
            gr.Markdown("### Results")
            # 统一结果展示区（模仿图中右下角的空白区域）
            # 用一个 Tab 或者一个通用的 Box 来展示 Export/Quiz/Summary 的结果
            result_display = gr.Textbox(
                label="Generated Content",
                lines=15,
                placeholder="Results from Export, Quiz, or Summary will appear here...",
                show_label=False
            )
            
            # User Guide 的内容显示框 (隐藏或作为 Modal 更好，但在现有结构下可以放下面或者用 Modal 替代)
            # 为了符合截图设计，User Guide 点击后可能是在中间对话框显示，或者弹出。
            # 这里暂时保留一个隐藏的 Markdown 区域用于逻辑兼容，或者让结果显示在 result_display 中。
            user_guide_display = gr.Markdown(visible=False)

    # ================== Logic Bindings ==================

    # 1. File Upload Logic
    def update_course_and_rag(file, doc_type_val):
        topics = extract_course_topics_from_file(file, doc_type_val)
        rag_chunks = build_rag_chunks_from_file(file, doc_type_val)
        # 更新 Memory Line 的状态显示 (示例)
        status_md = f"✅ **File Loaded:** {doc_type_val}\n\nAnalyzing content for Memory Line..."
        return topics, rag_chunks, status_md

    syllabus_file.change(
        fn=update_course_and_rag,
        inputs=[syllabus_file, doc_type],
        outputs=[course_outline_state, rag_chunks_state, session_status],
    )

    # 2. Chat Logic (Standard)
    def respond(message, chat_history, course_outline, weaknesses, cognitive_state, rag_chunks, model, lang, mode, doc_type_val):
        # ... (此处逻辑复用你原有的代码逻辑) ...
        # 为了简洁，这里直接调用原有的 chat_with_clare 等函数
        # 注意：你需要确保 import 了这些函数
        
        resolved_lang = detect_language(message or "", lang)
        
        if not message or not message.strip():
             return "", chat_history, weaknesses, cognitive_state, session_status.value

        # 更新状态
        weaknesses = update_weaknesses_from_message(message, weaknesses or [])
        cognitive_state = update_cognitive_state_from_message(message, cognitive_state)

        # RAG Check
        rag_context = retrieve_relevant_chunks(message, rag_chunks or [])

        # Chat
        answer, new_history = chat_with_clare(
            message=message,
            history=chat_history,
            model_name=model,
            language_preference=resolved_lang,
            learning_mode=mode,
            doc_type=doc_type_val,
            course_outline=course_outline,
            weaknesses=weaknesses,
            cognitive_state=cognitive_state,
            rag_context=rag_context
        )
        
        # 更新 Memory Line 状态文本 (模拟)
        new_status = render_session_status(mode, weaknesses, cognitive_state)
        
        return "", new_history, weaknesses, cognitive_state, new_status

    user_input.submit(
        respond,
        [user_input, chatbot, course_outline_state, weakness_state, cognitive_state_state, rag_chunks_state, model_name, language_preference, learning_mode, doc_type],
        [user_input, chatbot, weakness_state, cognitive_state_state, session_status]
    )

    # 3. Action Buttons (Right Sidebar) -> Output to `result_display`
    
    # Export
    def on_export(chat_history, course_outline, mode, weaknesses, cognitive_state):
        return export_conversation(chat_history, course_outline, mode, weaknesses, cognitive_state)

    export_btn.click(
        on_export,
        [chatbot, course_outline_state, learning_mode, weakness_state, cognitive_state_state],
        [result_display]
    )

    # Quiz
    def on_quiz(chat_history, course_outline, weaknesses, cognitive_state, model, lang):
        return generate_quiz_from_history(chat_history, course_outline, weaknesses, cognitive_state, model, lang)

    quiz_btn.click(
        on_quiz,
        [chatbot, course_outline_state, weakness_state, cognitive_state_state, model_name, language_preference],
        [result_display]
    )

    # Summary
    def on_summary(chat_history, course_outline, weaknesses, cognitive_state, model, lang):
        return summarize_conversation(chat_history, course_outline, weaknesses, cognitive_state, model, lang)

    summary_btn.click(
        on_summary,
        [chatbot, course_outline_state, weakness_state, cognitive_state_state, model_name, language_preference],
        [result_display]
    )

    # 4. Reset Logic
    def clear_all():
        empty_state = {"confusion": 0, "mastery": 0}
        default_status = render_session_status("Concept Explainer", [], empty_state)
        return [], [], empty_state, [], "", default_status

    clear_btn.click(
        clear_all,
        None,
        [chatbot, weakness_state, cognitive_state_state, rag_chunks_state, result_display, session_status],
        queue=False
    )
    
    # 5. User Guide Links (Logic to show text in Result box or popup)
    # 为了简化交互，点击 User Guide 按钮时，将内容显示在右侧 Result 框或者中间 Chat
    # 这里示例显示在右侧 Result 框
    def show_guide(section):
        return get_user_guide_section(section)

    ug_getting_started.click(lambda: show_guide("getting_started"), outputs=result_display)
    ug_mode_def.click(lambda: show_guide("mode_definition"), outputs=result_display)
    ug_how_works.click(lambda: show_guide("how_clare_works"), outputs=result_display)
    ug_memory_line.click(lambda: show_guide("memory_line"), outputs=result_display)

if __name__ == "__main__":
    demo.launch()