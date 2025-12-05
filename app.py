import gradio as gr
import os
import base64
from typing import List, Dict, Tuple, Optional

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
CLARE_RUN_PATH = "Clare_Run.png"

# ================== Base64 Helper ==================
def image_to_base64(image_path):
    if not os.path.exists(image_path):
        return "" 
    with open(image_path, "rb") as img_file:
        encoded_string = base64.b64encode(img_file.read()).decode('utf-8')
    if image_path.lower().endswith(".png"):
        mime = "image/png"
    elif image_path.lower().endswith(".jpg") or image_path.lower().endswith(".jpeg"):
        mime = "image/jpeg"
    else:
        mime = "image/png"
    return f"data:{mime};base64,{encoded_string}"

# ================== User Guide Content ==================
USER_GUIDE_SECTIONS = {
    "getting_started": "## Getting started\n\nWelcome to **Clare**...",
    "mode_definition": "## Mode Definition\n\nClare offers different teaching modes...",
    "how_clare_works": "## How Clare Works\n\nClare combines course context...",
    "memory_line": "## What is Memory Line?\n\n**Memory Line** is a visualization of your *learning reinforcement cycle*...",
    "learning_progress": "## Learning Progress Report\n\nThe Learning Progress Report highlights...",
    "how_files": "## How Clare Uses Your Files\n\nYour uploaded syllabus / slides / notes help Clare...",
    "micro_quiz": "## Micro-Quiz\n\nThe **Micro-Quiz** function provides a 1-minute self-check...",
    "summarization": "## Summarization\n\nClare can summarize lecture notes, PDFs, etc...",
    "export_conversation": "## Export Conversation\n\nYou can export your chat session for study review...",
    "faq": "## FAQ\n\n**Q: Does Clare give assignment answers?** No..."
}

# ================== CSS 样式表 ==================
CUSTOM_CSS = """
/* Header */
.header-container {
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 20px; background-color: #ffffff;
    border-bottom: 2px solid #f3f4f6; margin-bottom: 15px;
}

/* User Guide 美化 (无框风格) */
.user-guide-group { border: none !important; background: transparent !important; }
.clean-accordion { border: none !important; background: transparent !important; box-shadow: none !important; margin-bottom: 0px !important; padding: 0 !important; }
.clean-accordion > .label-wrap { border: none !important; background: transparent !important; padding: 8px 0 !important; font-size: 0.95rem !important; font-weight: 500 !important; color: #374151 !important; border-bottom: 1px solid #f3f4f6 !important; }
.clean-accordion > .label-wrap:hover { color: #000 !important; background: #f9fafb !important; }

/* Action 按钮加粗 & Tooltip */
.action-btn { font-weight: bold !important; font-size: 0.9rem !important; position: relative; overflow: visible !important; }
.action-btn:hover::before { content: "See User Guide for details"; position: absolute; bottom: 110%; left: 50%; transform: translateX(-50%); background-color: #333; color: #fff; padding: 5px 10px; border-radius: 5px; font-size: 12px; white-space: nowrap; z-index: 1000; pointer-events: none; opacity: 0; animation: fadeIn 0.2s forwards; }
.action-btn:hover::after { content: ""; position: absolute; bottom: 100%; left: 50%; margin-left: -5px; border-width: 5px; border-style: solid; border-color: #333 transparent transparent transparent; opacity: 0; animation: fadeIn 0.2s forwards; }

/* HTML Tooltip (Memory Line) */
.html-tooltip { border-bottom: 1px dashed #999; cursor: help; position: relative; }
.html-tooltip:hover::before { content: attr(data-tooltip); position: absolute; bottom: 120%; left: 0; background-color: #333; color: #fff; padding: 5px 8px; border-radius: 4px; font-size: 11px; white-space: nowrap; z-index: 100; pointer-events: none; }

/* Memory Line Box */
.memory-line-box { border: 1px solid #e5e7eb; padding: 12px; border-radius: 8px; background-color: #f9fafb; height: 100%; display: flex; flex-direction: column; justify-content: space-between; }

@keyframes fadeIn { to { opacity: 1; } }
"""

# ================== Gradio App ==================

with gr.Blocks(title="Clare – Hanbridge AI Teaching Assistant", css=CUSTOM_CSS) as demo:
    
    # State variables
    course_outline_state = gr.State(DEFAULT_COURSE_TOPICS)
    weakness_state = gr.State([])
    cognitive_state_state = gr.State({"confusion": 0, "mastery": 0})
    rag_chunks_state = gr.State([]) 

    # 1. Header (包含右上角 Log Out)
    gr.HTML(
        f"""
        <div class="header-container">
            <div style="display:flex; align-items:center; gap: 20px;">
                <img src="{image_to_base64(CLARE_LOGO_PATH)}" style="height: 75px; object-fit: contain;">
                <div style="display:flex; flex-direction:column;">
                    <div style="font-size: 32px; font-weight: 800; line-height: 1.1; color: #000;">
                        Clare
                        <span style="font-size: 18px; font-weight: 600; margin-left: 10px;">Your Personalized AI Tutor</span>
                    </div>
                    <div style="font-size: 14px; font-style: italic; color: #333; margin-top: 4px;">
                        Personalized guidance, review, and intelligent reinforcement - designed for how you learn
                    </div>
                </div>
            </div>
            <div style="text-align: right;">
                <img src="{image_to_base64(HANBRIDGE_LOGO_PATH)}" style="height: 55px; object-fit: contain; margin-bottom: 5px;">
                <div style="font-size: 12px; color: #666; margin-top: 4px; display:flex; align-items:center; justify-content:flex-end; gap:12px;">
                    <span>🎓 (Student Name) (Student Email/ID)</span>
                    <a href="#" style="color: #000; font-weight: bold; text-decoration: underline; font-size: 12px;">Log Out</a>
                </div>
            </div>
        </div>
        """
    )

    # 2. Main Layout
    with gr.Row():
        
        # === [Left Sidebar] ===
        with gr.Column(scale=1, min_width=200):
            clear_btn = gr.Button("Reset Conversation", variant="stop")
            
            # Model Settings (Locked)
            gr.Markdown("### Model Settings")
            model_name = gr.Textbox(label="Model", value="gpt-4.1-mini", interactive=False, lines=1)
            language_preference = gr.Radio(choices=["Auto", "English", "简体中文"], value="Auto", label="Language")
            
            learning_mode = gr.Radio(
                choices=LEARNING_MODES,
                value="Concept Explainer",
                label="Learning Mode",
                info="See User Guide for mode definitions details." 
            )

            # User Guide (无框列表风格)
            with gr.Accordion("User Guide", open=True, elem_classes="user-guide-group"):
                with gr.Accordion("Getting Started", open=False, elem_classes="clean-accordion"): gr.Markdown(USER_GUIDE_SECTIONS["getting_started"])
                with gr.Accordion("Mode Definition", open=False, elem_classes="clean-accordion"): gr.Markdown(USER_GUIDE_SECTIONS["mode_definition"])
                with gr.Accordion("How Clare Works", open=False, elem_classes="clean-accordion"): gr.Markdown(USER_GUIDE_SECTIONS["how_clare_works"])
                with gr.Accordion("What is Memory Line", open=False, elem_classes="clean-accordion"): gr.Markdown(USER_GUIDE_SECTIONS["memory_line"])
                with gr.Accordion("Learning Progress Report", open=False, elem_classes="clean-accordion"): gr.Markdown(USER_GUIDE_SECTIONS["learning_progress"])
                with gr.Accordion("How Clare Uses Your Files", open=False, elem_classes="clean-accordion"): gr.Markdown(USER_GUIDE_SECTIONS["how_files"])
                with gr.Accordion("Micro-Quiz", open=False, elem_classes="clean-accordion"): gr.Markdown(USER_GUIDE_SECTIONS["micro_quiz"])
                with gr.Accordion("Summarization", open=False, elem_classes="clean-accordion"): gr.Markdown(USER_GUIDE_SECTIONS["summarization"])
                with gr.Accordion("Export Conversation", open=False, elem_classes="clean-accordion"): gr.Markdown(USER_GUIDE_SECTIONS["export_conversation"])
                with gr.Accordion("FAQ", open=False, elem_classes="clean-accordion"): gr.Markdown(USER_GUIDE_SECTIONS["faq"])
            
            # 底部 Settings & Copyright
            gr.Markdown("---")
            gr.Button("System Settings", size="sm", variant="secondary")
            
            # 署名 (Footer)
            gr.HTML(
                """
                <div style="font-size: 11px; color: #9ca3af; margin-top: 15px; text-align: left;">
                    © 2025 Made by <a href="https://www.linkedin.com/in/qinghua-xia-479199252/" target="_blank" style="color: #6b7280; text-decoration: underline;">Sarah Xia</a>
                </div>
                """
            )

        # === [Center Main] ===
        with gr.Column(scale=3):
            
            # Upload & Memory Line Row
            with gr.Row():
                # Upload Column
                with gr.Column(scale=1):
                    # 调大高度 height=160
                    syllabus_file = gr.File(
                        file_types=[".docx", ".pdf", ".pptx"], 
                        file_count="single", 
                        height=160, 
                        label="Upload file (.docx/.pdf/.pptx)"
                    )
                    # 下拉框 + 查看文档按钮
                    with gr.Row():
                        doc_type = gr.Dropdown(choices=DOC_TYPES, value="Syllabus", label="File type", container=False, scale=3)
                        # 这里添加 "Loaded Docs" 按钮/指示器
                        docs_btn = gr.Button("📂 Loaded Docs", size="sm", variant="secondary", scale=2, min_width=80)
                
                # Memory Line Column
                with gr.Column(scale=1):
                    with gr.Group(elem_classes="memory-line-box"):
                        gr.HTML(
                            f"""
                            <div style="font-weight:bold; font-size:14px; margin-bottom:5px;">
                                <span class="html-tooltip" data-tooltip="See User Guide for explanation">Memory Line</span>
                            </div>
                            <div style="position: relative; height: 35px; margin-top: 10px; margin-bottom: 5px;">
                                <div style="position: absolute; bottom: 5px; left: 0; width: 100%; height: 8px; background-color: #e5e7eb; border-radius: 4px;"></div>
                                <div style="position: absolute; bottom: 5px; left: 0; width: 40%; height: 8px; background-color: #8B1A1A; border-radius: 4px 0 0 4px;"></div>
                                <img src="{image_to_base64(CLARE_RUN_PATH)}" style="position: absolute; left: 36%; bottom: 8px; height: 35px; z-index: 10;">
                            </div>
                            <div style="display:flex; justify-content:space-between; align-items:center;">
                                <div style="font-size: 12px; color: #666;">Next Review: T+7</div>
                                <div style="font-size: 12px; color: #004a99; text-decoration:underline; cursor:pointer;">Report ⬇️</div>
                            </div>
                            """
                        )
                        review_btn = gr.Button("Review Now", size="sm", variant="primary")
                        session_status = gr.Markdown(visible=False)

            # Chat Interface
            gr.Markdown(
                """
                <div style="background-color:#f9fafb; padding:10px; border-radius:5px; margin-top:10px; font-size:0.9em; color:#555;">
                ✦ <b>Instruction:</b> Use different learning modes to change Clare's teaching style.<br>
                ✦ <b>Example:</b> "Why does context length matter?" or "How does RAG reduce hallucination?"
                </div>
                """
            )
            chatbot = gr.Chatbot(label="", height=450, avatar_images=(None, CLARE_LOGO_PATH), show_label=False, bubble_full_width=False)
            user_input = gr.Textbox(label="Your Input", placeholder="Ask about a concept, your assignment, or let Clare test you...", show_label=False, container=True, autofocus=True)

        # === [Right Sidebar] ===
        with gr.Column(scale=1, min_width=180):
            
            # 占位符：用于将 Actions 向下推，与 Chatbox 顶部对齐
            # 上传区+MemoryLine 大约高度160px + Gap，设置 200px 左右比较稳妥
            gr.HTML("<div style='height: 210px; width: 100%;'></div>")
            
            gr.Markdown("### Actions")
            
            export_btn = gr.Button("Export Conversation", size="sm", elem_classes="action-btn")
            quiz_btn = gr.Button("Let's Try (Micro-Quiz)", size="sm", elem_classes="action-btn")
            summary_btn = gr.Button("Summarization", size="sm", elem_classes="action-btn")
            
            gr.Markdown("### Results")
            result_display = gr.Textbox(label="Generated Content", lines=15, placeholder="Results...", show_label=False)

    # ================== Logic Bindings ==================

    def update_course_and_rag(file, doc_type_val):
        topics = extract_course_topics_from_file(file, doc_type_val)
        rag_chunks = build_rag_chunks_from_file(file, doc_type_val)
        status_md = f"✅ **File Loaded:** {doc_type_val}\n\nAnalyzing content for Memory Line..."
        return topics, rag_chunks, status_md

    syllabus_file.change(update_course_and_rag, [syllabus_file, doc_type], [course_outline_state, rag_chunks_state, session_status])

    # 简单的 Loaded Docs 提示逻辑
    docs_btn.click(lambda: gr.Info("Current Context: Syllabus.pdf (Uploaded), Course_Intro.docx (System)", title="Loaded Documents"))

    def respond(message, chat_history, course_outline, weaknesses, cognitive_state, rag_chunks, model, lang, mode, doc_type_val):
        resolved_lang = detect_language(message or "", lang)
        if not message or not message.strip():
             return "", chat_history, weaknesses, cognitive_state, session_status.value
        weaknesses = update_weaknesses_from_message(message, weaknesses or [])
        cognitive_state = update_cognitive_state_from_message(message, cognitive_state)
        rag_context = retrieve_relevant_chunks(message, rag_chunks or [])
        answer, new_history = chat_with_clare(message, chat_history, model, resolved_lang, mode, doc_type_val, course_outline, weaknesses, cognitive_state, rag_context)
        new_status = render_session_status(mode, weaknesses, cognitive_state)
        return "", new_history, weaknesses, cognitive_state, new_status

    user_input.submit(respond, [user_input, chatbot, course_outline_state, weakness_state, cognitive_state_state, rag_chunks_state, model_name, language_preference, learning_mode, doc_type], [user_input, chatbot, weakness_state, cognitive_state_state, session_status])

    export_btn.click(lambda h, c, m, w, cog: export_conversation(h, c, m, w, cog), [chatbot, course_outline_state, learning_mode, weakness_state, cognitive_state_state], [result_display])
    quiz_btn.click(lambda h, c, w, cog, m, l: generate_quiz_from_history(h, c, w, cog, m, l), [chatbot, course_outline_state, weakness_state, cognitive_state_state, model_name, language_preference], [result_display])
    summary_btn.click(lambda h, c, w, cog, m, l: summarize_conversation(h, c, w, cog, m, l), [chatbot, course_outline_state, weakness_state, cognitive_state_state, model_name, language_preference], [result_display])
    
    def clear_all():
        empty_state = {"confusion": 0, "mastery": 0}
        default_status = render_session_status("Concept Explainer", [], empty_state)
        return [], [], empty_state, [], "", default_status
    clear_btn.click(clear_all, None, [chatbot, weakness_state, cognitive_state_state, rag_chunks_state, result_display, session_status], queue=False)

if __name__ == "__main__":
    demo.launch()