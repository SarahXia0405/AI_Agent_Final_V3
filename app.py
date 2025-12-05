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

# ================== Assets (图片路径) ==================
HANBRIDGE_LOGO_PATH = "hanbridge_logo.png"
CLARE_LOGO_PATH = "clare_mascot.png"
CLARE_RUN_PATH = "Clare_Run.png"

# ================== 【核心修改】Base64 图片转换函数 ==================
def image_to_base64(image_path):
    """将本地图片转换为 Base64 字符串，直接嵌入 HTML，避免路径错误"""
    if not os.path.exists(image_path):
        return "" # 如果文件不存在，返回空
    with open(image_path, "rb") as img_file:
        encoded_string = base64.b64encode(img_file.read()).decode('utf-8')
    # 根据文件扩展名决定 MIME type
    if image_path.lower().endswith(".png"):
        mime = "image/png"
    elif image_path.lower().endswith(".jpg") or image_path.lower().endswith(".jpeg"):
        mime = "image/jpeg"
    else:
        mime = "image/png"
    return f"data:{mime};base64,{encoded_string}"

# ================== CSS (样式调整) ==================
CUSTOM_CSS = """
/* 顶部 Header 容器样式 */
.header-container {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 20px;
    background-color: #ffffff;
    border-bottom: 2px solid #f3f4f6;
    margin-bottom: 15px;
}

/* User Guide 链接样式 */
#user-guide-links button {
    background: transparent !important; border: none !important; box-shadow: none !important;
    padding: 2px 0 !important; margin: 1px 0 !important; text-align: left !important;
    color: #004a99 !important; text-decoration: underline; font-size: 0.8rem;
}
#user-guide-links button:hover { color: #002b66 !important; }

/* Memory Line 区域样式 */
.memory-line-box {
    border: 1px solid #e5e7eb;
    padding: 12px;
    border-radius: 8px;
    background-color: #f9fafb;
    height: 100%; 
}
"""

# ========= Clare User Guide Content (保持原样) =========
USER_GUIDE_SECTIONS = {
    "getting_started": "## Getting started\n\nWelcome to **Clare**...",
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

    # ============ 1. 顶部 Header (使用 Base64 嵌入图片) ============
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

    # ============ 2. 主体分栏布局 ============
    with gr.Row():
        
        # ============ [左侧] 控制面板 Sidebar ============
        with gr.Column(scale=1, min_width=200):
            clear_btn = gr.Button("Reset Conversation", variant="stop")
            
            gr.Markdown("### Model Settings")
            model_name = gr.Textbox(label="Model", value=DEFAULT_MODEL, lines=1)
            language_preference = gr.Radio(
                choices=["Auto", "English", "简体中文"], 
                value="Auto", 
                label="Language"
            )
            
            learning_mode = gr.Radio(
                choices=LEARNING_MODES,
                value="Concept Explainer",
                label="Learning Mode",
                info="Select style"
            )

            with gr.Accordion("User Guide", open=False):
                with gr.Column(elem_id="user-guide-links"):
                    ug_getting_started = gr.Button("Getting started")
                    ug_mode_def = gr.Button("Mode Definition")
                    ug_how_works = gr.Button("How Clare Works")
                    ug_memory_line = gr.Button("What is Memory Line")
            
            with gr.Group():
                gr.Button("System Settings", variant="secondary")
                gr.Button("Log Out", variant="secondary")

        # ============ [中间] 主内容区 Center Main ============
        with gr.Column(scale=3):
            
            # 上半部分：上传区 + Memory Line
            with gr.Row():
                # --- Upload File ---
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
                
                # --- Memory Line (使用 Base64 嵌入奔跑图片) ---
                with gr.Column(scale=1):
                    gr.HTML(
                        f"""
                        <div class="memory-line-box">
                            <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:5px; font-weight:bold;">
                                <span>Memory Line <span style="font-weight:normal; color:#999; cursor:help;" title="Visualizes your spaced repetition progress">?</span></span>
                            </div>
                            
                            <div style="position: relative; height: 35px; margin-top: 15px; margin-bottom: 5px;">
                                <div style="position: absolute; bottom: 5px; left: 0; width: 100%; height: 8px; background-color: #e5e7eb; border-radius: 4px;"></div>
                                <div style="position: absolute; bottom: 5px; left: 0; width: 40%; height: 8px; background-color: #8B1A1A; border-radius: 4px 0 0 4px;"></div>
                                <img src="{image_to_base64(CLARE_RUN_PATH)}" style="position: absolute; left: 36%; bottom: 8px; height: 35px; z-index: 10;">
                            </div>

                            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px;">
                                <div style="font-size: 12px; color: #666;">Next Review: T+7</div>
                                <div style="font-size: 12px; color: #004a99; text-decoration:underline; cursor:pointer;">
                                    Learning Progress Report ⬇️
                                </div>
                            </div>
                        </div>
                        """
                    )
                    review_btn = gr.Button("Review Now", size="sm", variant="primary")
                    session_status = gr.Markdown(visible=False)

            # --- Chat Interface ---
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
                # 聊天框内的头像也可以使用 Base64，但 Gradio 的 avatar_images 
                # 通常直接接受路径即可（因为它内部会处理）。
                # 如果这里头像也不显示，请告诉我，我再改这里。目前保持路径。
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
            export_btn = gr.Button("Export Conversation", size="sm")
            quiz_btn = gr.Button("Let's Try (Micro-Quiz)", size="sm")
            summary_btn = gr.Button("Summarization", size="sm")
            
            gr.Markdown("### Results")
            result_display = gr.Textbox(
                label="Generated Content",
                lines=15,
                placeholder="Results from Export, Quiz, or Summary will appear here...",
                show_label=False
            )

    # ================== Logic Bindings (逻辑部分保持不变) ==================

    def update_course_and_rag(file, doc_type_val):
        topics = extract_course_topics_from_file(file, doc_type_val)
        rag_chunks = build_rag_chunks_from_file(file, doc_type_val)
        status_md = f"✅ **File Loaded:** {doc_type_val}\n\nAnalyzing content for Memory Line..."
        return topics, rag_chunks, status_md

    syllabus_file.change(
        fn=update_course_and_rag,
        inputs=[syllabus_file, doc_type],
        outputs=[course_outline_state, rag_chunks_state, session_status],
    )

    def respond(message, chat_history, course_outline, weaknesses, cognitive_state, rag_chunks, model, lang, mode, doc_type_val):
        resolved_lang = detect_language(message or "", lang)
        
        if not message or not message.strip():
             return "", chat_history, weaknesses, cognitive_state, session_status.value

        weaknesses = update_weaknesses_from_message(message, weaknesses or [])
        cognitive_state = update_cognitive_state_from_message(message, cognitive_state)
        rag_context = retrieve_relevant_chunks(message, rag_chunks or [])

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
        
        new_status = render_session_status(mode, weaknesses, cognitive_state)
        return "", new_history, weaknesses, cognitive_state, new_status

    user_input.submit(
        respond,
        [user_input, chatbot, course_outline_state, weakness_state, cognitive_state_state, rag_chunks_state, model_name, language_preference, learning_mode, doc_type],
        [user_input, chatbot, weakness_state, cognitive_state_state, session_status]
    )

    def on_export(chat_history, course_outline, mode, weaknesses, cognitive_state):
        return export_conversation(chat_history, course_outline, mode, weaknesses, cognitive_state)

    export_btn.click(
        on_export,
        [chatbot, course_outline_state, learning_mode, weakness_state, cognitive_state_state],
        [result_display]
    )

    def on_quiz(chat_history, course_outline, weaknesses, cognitive_state, model, lang):
        return generate_quiz_from_history(chat_history, course_outline, weaknesses, cognitive_state, model, lang)

    quiz_btn.click(
        on_quiz,
        [chatbot, course_outline_state, weakness_state, cognitive_state_state, model_name, language_preference],
        [result_display]
    )

    def on_summary(chat_history, course_outline, weaknesses, cognitive_state, model, lang):
        return summarize_conversation(chat_history, course_outline, weaknesses, cognitive_state, model, lang)

    summary_btn.click(
        on_summary,
        [chatbot, course_outline_state, weakness_state, cognitive_state_state, model_name, language_preference],
        [result_display]
    )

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
    
    def show_guide(section):
        return get_user_guide_section(section)

    ug_getting_started.click(lambda: show_guide("getting_started"), outputs=result_display)
    ug_mode_def.click(lambda: show_guide("mode_definition"), outputs=result_display)
    ug_how_works.click(lambda: show_guide("how_clare_works"), outputs=result_display)
    ug_memory_line.click(lambda: show_guide("memory_line"), outputs=result_display)

if __name__ == "__main__":
    # 移除 allowed_paths，因为 Base64 不需要它
    demo.launch()