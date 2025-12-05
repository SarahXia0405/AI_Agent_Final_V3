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
# 根据你的截图文件名配置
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

# ================== CSS (悬停提示 Tooltip 样式) ==================
CUSTOM_CSS = """
/* Header */
.header-container {
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 20px; background-color: #ffffff;
    border-bottom: 2px solid #f3f4f6; margin-bottom: 15px;
}

/* User Guide Accordion */
.user-guide-item { margin-bottom: 5px; }

/* Memory Line Box */
.memory-line-box {
    border: 1px solid #e5e7eb; padding: 12px; border-radius: 8px;
    background-color: #f9fafb; height: 100%;
    display: flex; flex-direction: column; justify-content: space-between;
}

/* === CSS Tooltip Logic (纯 CSS 实现悬停提示) === 
   应用于 Buttons (.action-btn) 和 HTML 元素 (.html-tooltip)
*/

/* 1. 针对 Gradio 按钮的 Tooltip */
.action-btn {
    position: relative;
    overflow: visible !important; /* 允许提示框超出按钮边界 */
}
.action-btn:hover::before {
    content: "See User Guide for details"; /* 提示文字 */
    position: absolute;
    bottom: 110%; /* 显示在按钮上方 */
    left: 50%;
    transform: translateX(-50%);
    background-color: #333;
    color: #fff;
    padding: 5px 10px;
    border-radius: 5px;
    font-size: 12px;
    white-space: nowrap;
    z-index: 1000;
    pointer-events: none;
    box-shadow: 0 2px 5px rgba(0,0,0,0.2);
    opacity: 0;
    animation: fadeIn 0.2s forwards;
}
/* 小三角箭头 */
.action-btn:hover::after {
    content: "";
    position: absolute;
    bottom: 100%;
    left: 50%;
    margin-left: -5px;
    border-width: 5px;
    border-style: solid;
    border-color: #333 transparent transparent transparent;
    opacity: 0;
    animation: fadeIn 0.2s forwards;
}

/* 2. 针对 HTML 文本的 Tooltip (Memory Line Title) */
.html-tooltip {
    border-bottom: 1px dashed #999; /* 虚线表示可悬停 */
    cursor: help;
    position: relative;
}
.html-tooltip:hover::before {
    content: attr(data-tooltip);
    position: absolute;
    bottom: 120%;
    left: 0;
    background-color: #333;
    color: #fff;
    padding: 5px 8px;
    border-radius: 4px;
    font-size: 11px;
    white-space: nowrap;
    z-index: 100;
    pointer-events: none;
}

@keyframes fadeIn { to { opacity: 1; } }
"""

# ================== Gradio App ==================

with gr.Blocks(title="Clare – Hanbridge AI Teaching Assistant", css=CUSTOM_CSS) as demo:
    
    # State variables
    course_outline_state = gr.State(DEFAULT_COURSE_TOPICS)
    weakness_state = gr.State([])
    cognitive_state_state = gr.State({"confusion": 0, "mastery": 0})
    rag_chunks_state = gr.State([]) 

    # 1. Header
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
                <div style="font-size: 12px; color: #666;">
                    🎓 (Student Name) (Student Email/ID)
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
            
            # Model Settings
            gr.Markdown("### Model Settings")
            model_name = gr.Textbox(label="Model", value=DEFAULT_MODEL, lines=1)
            language_preference = gr.Radio(choices=["Auto", "English", "简体中文"], value="Auto", label="Language")
            
            # Learning Mode (Use `info` for built-in hint)
            learning_mode = gr.Radio(
                choices=LEARNING_MODES,
                value="Concept Explainer",
                label="Learning Mode",
                info="See User Guide for mode definitions details." 
            )

            # User Guide Accordion
            with gr.Accordion("User Guide", open=True):
                with gr.Accordion("Getting Started", open=False, elem_classes="user-guide-item"):
                    gr.Markdown(USER_GUIDE_SECTIONS["getting_started"])
                with gr.Accordion("Mode Definition", open=False, elem_classes="user-guide-item"):
                    gr.Markdown(USER_GUIDE_SECTIONS["mode_definition"])
                with gr.Accordion("How Clare Works", open=False, elem_classes="user-guide-item"):
                    gr.Markdown(USER_GUIDE_SECTIONS["how_clare_works"])
                with gr.Accordion("What is Memory Line", open=False, elem_classes="user-guide-item"):
                    gr.Markdown(USER_GUIDE_SECTIONS["memory_line"])
                with gr.Accordion("Learning Progress Report", open=False, elem_classes="user-guide-item"):
                    gr.Markdown(USER_GUIDE_SECTIONS["learning_progress"])
                with gr.Accordion("How Clare Uses Your Files", open=False, elem_classes="user-guide-item"):
                    gr.Markdown(USER_GUIDE_SECTIONS["how_files"])
                with gr.Accordion("Micro-Quiz", open=False, elem_classes="user-guide-item"):
                    gr.Markdown(USER_GUIDE_SECTIONS["micro_quiz"])
                with gr.Accordion("Summarization", open=False, elem_classes="user-guide-item"):
                    gr.Markdown(USER_GUIDE_SECTIONS["summarization"])
                with gr.Accordion("Export Conversation", open=False, elem_classes="user-guide-item"):
                    gr.Markdown(USER_GUIDE_SECTIONS["export_conversation"])
                with gr.Accordion("FAQ", open=False, elem_classes="user-guide-item"):
                    gr.Markdown(USER_GUIDE_SECTIONS["faq"])
            
            with gr.Group():
                gr.Button("System Settings", variant="secondary")
                gr.Button("Log Out", variant="secondary")

        # === [Center Main] ===
        with gr.Column(scale=3):
            
            # Upload & Memory Line
            with gr.Row():
                # Upload
                with gr.Column(scale=1):
                    syllabus_file = gr.File(file_types=[".docx", ".pdf", ".pptx"], file_count="single", height=100, label="Upload File")
                    doc_type = gr.Dropdown(choices=DOC_TYPES, value="Syllabus", label="File type", container=False)
                
                # Memory Line
                with gr.Column(scale=1):
                    with gr.Group(elem_classes="memory-line-box"):
                        # 使用 HTML class 实现悬停提示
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
                        # Review Button
                        review_btn = gr.Button("Review Now", size="sm", variant="primary")
                        session_status = gr.Markdown(visible=False)

            # Chat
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
            gr.Markdown("### Actions")
            
            # Action Buttons: 使用 elem_classes="action-btn" 来激活 CSS Tooltip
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