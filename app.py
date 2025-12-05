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
    "getting_started": """
Welcome to **Clare — Your Personalized AI Tutor**.

Clare is designed to support your learning through:
- Clear explanations of course concepts
- Socratic-style reasoning guidance
- Personalized reinforcement based on learning science
- Course-aligned answers using your uploaded materials
- Micro-quizzes & summaries to strengthen understanding

**To begin:**
1. Select your **Learning Mode** on the left
2. (Optional) Upload your **syllabus / slides / notes** at the top
3. Ask Clare any question about your course, assignment, or study plan.
""",
    "mode_definition": """
Clare offers different teaching modes to match how you prefer to learn.

### Concept Explainer
Clear, structured explanations with examples — ideal for learning new topics.

### Socratic Tutor
Clare asks guiding questions instead of giving direct answers.
Helps you build reasoning and problem-solving skills.

### Exam Prep / Quiz
Generates short practice questions aligned with your course week.
Useful for self-testing and preparing for exams.

### Assignment Helper
Helps you interpret assignment prompts, plan structure, and understand requirements.
❗ Clare does **not** produce full assignment answers (academic integrity).

### Quick Summary
Gives brief summaries of slides, reading materials, or long questions.
""",
    "how_clare_works": """
Clare combines **course context + learning science + AI reasoning** to generate answers.

Clare uses:
- **Your selected Learning Mode**: Determines tone, depth, and interaction style.
- **Your uploaded course files**: Syllabus, slides, or papers help align answers with your specific course.
- **Reinforcement learning cycle**: Answers may prioritize key concepts you’re likely to forget.
- **Adaptive explanation depth**: Clare can adjust complexity depending on your previous interactions.
- **Responsible AI principles**: Avoids harmful output and preserves academic integrity.
""",
    "memory_line": """
**Memory Line** is a visualization of your *learning reinforcement cycle*.

Based on the **forgetting-curve model**, Clare organizes your review topics into:
- **T+0 (Current Week)** – new concepts
- **T+7** – first spaced review
- **T+14** – reinforcement review
- **T+30** – long-term consolidation

Clare uses these cycles to decide:
- Which concepts to reinforce today
- Which explanations to prioritize
- When to introduce quick review questions

**Review Now** will generate a small set of concepts that are due for spaced repetition.
""",
    "learning_progress": """
The Learning Progress Report highlights:
- **Concepts mastered**
- **Concepts in progress**
- **Concepts due for review**
- Your recent **micro-quiz results**
- Suggested **next-step topics**

You can download a **summary** at any time to use as study notes.
""",
    "how_files": """
Your uploaded syllabus / slides / notes help Clare:

- Align explanations with your exact course
- Use terminology consistent with your professor
- Improve factual accuracy
- Generate personalized reinforcement content

🔒 **Privacy**
- Files are used only within your session
- They are not kept as permanent training data

Accepted formats: **.docx / .pdf / .pptx**
""",
    "micro_quiz": """
The **Micro-Quiz** function provides a:

- 1-minute self-check
- 1–3 questions based on your recent topics
- Instant feedback

Micro-quizzes strengthen your memory and are part of Clare’s reinforcement system.
""",
    "summarization": """
Clare can summarize:

- Lecture notes
- Uploaded PDFs
- Long conversation threads
- Complex concepts

Summary styles can include:
- Bullet points
- Key ideas
- Study notes
- Comparison-style highlights.
""",
    "export_conversation": """
You can export your chat session for:

- Study review
- Exam preparation
- Documentation for tutoring help
- Saving important explanations

Export format: **Markdown / plain text**.
""",
    "faq": """
**Q: Does Clare give assignment answers?**
No. Clare assists with understanding and planning but does **not** generate full solutions.

**Q: Does Clare replace lectures or TA office hours?**
No. Clare supplements your learning by providing on-demand guidance.

**Q: Can Clare explain my professor’s slides?**
Yes — upload your slides so Clare can align explanations with your course.

**Q: What languages does Clare support?**
Currently: English & 简体中文.
"""
}

# ================== CSS 样式表 ==================
CUSTOM_CSS = """
/* --- Login Page --- */
.login-container {
    max-width: 500px !important;
    margin: 100px auto !important;
    padding: 40px !important;
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
    text-align: center;
}
.login-btn {
    background-color: #8B1A1A !important;
    color: white !important;
    font-weight: bold !important;
    margin-top: 20px !important;
}

/* --- Main Header --- */
.header-container {
    padding: 10px 20px; 
    background-color: #ffffff;
    border-bottom: 2px solid #f3f4f6; 
    margin-bottom: 15px;
    display: flex;
    align-items: center;
}

/* 伪装成 Link 的 Button (Log Out) */
.link-btn {
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
    color: #000 !important;
    text-decoration: underline;
    font-weight: bold !important;
    font-size: 12px !important;
    padding: 0 5px !important;
    min-width: auto !important;
}
.link-btn:hover {
    color: #cc0000 !important;
}

/* User Guide 样式 */
.main-user-guide { border: none !important; background: transparent !important; box-shadow: none !important; }
.main-user-guide > .label-wrap { border: none !important; background: transparent !important; padding: 10px 0 !important; }
.main-user-guide > .label-wrap span { font-size: 1.3rem !important; font-weight: 800 !important; color: #111827 !important; }

.clean-accordion { border: none !important; background: transparent !important; box-shadow: none !important; margin-bottom: 0px !important; padding: 0 !important; border-radius: 0 !important; }
.clean-accordion > .label-wrap { padding: 8px 5px !important; border: none !important; background: transparent !important; border-bottom: 1px solid #e5e7eb !important; }
.clean-accordion > .label-wrap span { font-size: 0.9rem !important; font-weight: 500 !important; color: #374151 !important; }
.clean-accordion > .label-wrap:hover { background-color: #f9fafb !important; }

/* Action 按钮 & Tooltip */
.action-btn { font-weight: bold !important; font-size: 0.9rem !important; position: relative; overflow: visible !important; }
.action-btn:hover::before { content: "See User Guide for details"; position: absolute; bottom: 110%; left: 50%; transform: translateX(-50%); background-color: #333; color: #fff; padding: 5px 10px; border-radius: 5px; font-size: 12px; white-space: nowrap; z-index: 1000; pointer-events: none; opacity: 0; animation: fadeIn 0.2s forwards; }
.action-btn:hover::after { content: ""; position: absolute; bottom: 100%; left: 50%; margin-left: -5px; border-width: 5px; border-style: solid; border-color: #333 transparent transparent transparent; opacity: 0; animation: fadeIn 0.2s forwards; }

.html-tooltip { border-bottom: 1px dashed #999; cursor: help; position: relative; }
.html-tooltip:hover::before { content: attr(data-tooltip); position: absolute; bottom: 120%; left: 0; background-color: #333; color: #fff; padding: 5px 8px; border-radius: 4px; font-size: 11px; white-space: nowrap; z-index: 100; pointer-events: none; }

/* Memory Line Box */
.memory-line-box { border: 1px solid #e5e7eb; padding: 12px; border-radius: 8px; background-color: #f9fafb; height: 100%; display: flex; flex-direction: column; justify-content: space-between; }

@keyframes fadeIn { to { opacity: 1; } }
"""

# ================== Gradio App ==================

with gr.Blocks(title="Clare – Hanbridge AI Teaching Assistant", css=CUSTOM_CSS) as demo:
    
    # 全局状态
    course_outline_state = gr.State(DEFAULT_COURSE_TOPICS)
    weakness_state = gr.State([])
    cognitive_state_state = gr.State({"confusion": 0, "mastery": 0})
    rag_chunks_state = gr.State([])
    
    # 登录状态
    user_name_state = gr.State("")
    user_id_state = gr.State("")

    # ================== Layer 1: Login View ==================
    with gr.Group(visible=True) as login_view:
        with gr.Column(elem_classes="login-container"):
            # Logo Area
            gr.HTML(
                f"""
                <div style="display:flex; justify-content:center; gap:20px; margin-bottom:20px;">
                    <img src="{image_to_base64(CLARE_LOGO_PATH)}" style="height: 80px;">
                    <img src="{image_to_base64(HANBRIDGE_LOGO_PATH)}" style="height: 60px; margin-top:10px;">
                </div>
                <h1 style="font-size: 24px; font-weight: bold; margin-bottom: 5px;">Welcome to Clare</h1>
                <p style="color: #666; margin-bottom: 30px;">Your Personalized AI Tutor</p>
                """
            )
            
            login_name = gr.Textbox(label="Student Name", placeholder="Enter your full name", autofocus=True)
            login_id = gr.Textbox(label="Student ID / Email", placeholder="Enter your student ID or email")
            
            login_btn = gr.Button("Enter Class", elem_classes="login-btn", size="lg")
            
            login_msg = gr.Markdown(visible=False) # 错误提示占位

    # ================== Layer 2: Main App View ==================
    with gr.Group(visible=False) as main_view:
        
        # --- Custom Header (Using Row for Alignment) ---
        with gr.Row(elem_classes="header-container"):
            # Left: Mascot & Title
            with gr.Column(scale=1):
                gr.HTML(
                    f"""
                    <div style="display:flex; align-items:center; gap: 20px;">
                        <img src="{image_to_base64(CLARE_LOGO_PATH)}" style="height: 75px; object-fit: contain;">
                        <div style="display:flex; flex-direction:column;">
                            <div style="font-size: 32px; font-weight: 800; line-height: 1.1; color: #000;">
                                Clare
                                <span style="font-size: 18px; font-weight: 600; margin-left: 10px;">Your Personalized AI Tutor</span>
                            </div>
                            <div style="font-size: 14px; font-style: italic; color: #333; margin-top: 4px;">
                                Personalized guidance, review, and intelligent reinforcement
                            </div>
                        </div>
                    </div>
                    """
                )
            
            # Right: Hanbridge Logo + Student Info + Logout
            with gr.Column(scale=1):
                # 顶部放 Logo，居右
                gr.HTML(
                    f"""
                    <div style="display:flex; justify-content:flex-end; margin-bottom: 5px;">
                        <img src="{image_to_base64(HANBRIDGE_LOGO_PATH)}" style="height: 55px; object-fit: contain;">
                    </div>
                    """
                )
                # 下面放 Info 和 Logout 按钮，使用 Row 紧凑排列
                with gr.Row():
                    # 这里放一个空的 Column 把内容挤到右边
                    with gr.Column(scale=1): pass 
                    
                    # 真正的内容在右边
                    with gr.Column(scale=0, min_width=300):
                        with gr.Row(elem_classes="no-gap"):
                            student_info_disp = gr.Markdown(value="", elem_id="student-info")
                            logout_btn = gr.Button("Log Out", elem_classes="link-btn")

        # --- Main Layout (Sidebar + Center + Right) ---
        with gr.Row():
            
            # === Left Sidebar ===
            with gr.Column(scale=1, min_width=200):
                clear_btn = gr.Button("Reset Conversation", variant="stop")
                
                gr.Markdown("### Model Settings")
                model_name = gr.Textbox(label="Model", value="gpt-4.1-mini", interactive=False, lines=1)
                language_preference = gr.Radio(choices=["Auto", "English", "简体中文"], value="Auto", label="Language")
                
                learning_mode = gr.Radio(
                    choices=LEARNING_MODES,
                    value="Concept Explainer",
                    label="Learning Mode",
                    info="See User Guide for mode definitions details." 
                )

                # User Guide
                with gr.Accordion("User Guide", open=True, elem_classes="main-user-guide"):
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
                
                gr.Markdown("---")
                gr.Button("System Settings", size="sm", variant="secondary")
                
                gr.HTML(
                    """
                    <div style="font-size: 11px; color: #9ca3af; margin-top: 15px; text-align: left;">
                        © 2025 Made by <a href="https://www.linkedin.com/in/qinghua-xia-479199252/" target="_blank" style="color: #6b7280; text-decoration: underline;">Sarah Xia</a>
                    </div>
                    """
                )

            # === Center Main ===
            with gr.Column(scale=3):
                
                # Upload & Memory Line
                with gr.Row():
                    # [Left] Upload
                    with gr.Column(scale=2): 
                        with gr.Row():
                            with gr.Column(scale=3):
                                # 调大高度 height=160
                                syllabus_file = gr.File(
                                    file_types=[".docx", ".pdf", ".pptx"], 
                                    file_count="single", 
                                    height=160, 
                                    label="Upload file (.docx/.pdf/.pptx)"
                                )
                            with gr.Column(scale=1): 
                                doc_type = gr.Dropdown(choices=DOC_TYPES, value="Syllabus", label="", container=False)
                                docs_btn = gr.Button("📂 Loaded Docs", size="sm", variant="secondary")
                    
                    # [Right] Memory Line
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

            # === Right Sidebar ===
            with gr.Column(scale=1, min_width=180):
                gr.HTML("<div style='height: 210px; width: 100%;'></div>") # Spacer
                
                gr.Markdown("### Actions")
                export_btn = gr.Button("Export Conversation", size="sm", elem_classes="action-btn")
                quiz_btn = gr.Button("Let's Try (Micro-Quiz)", size="sm", elem_classes="action-btn")
                summary_btn = gr.Button("Summarization", size="sm", elem_classes="action-btn")
                
                gr.Markdown("### Results")
                result_display = gr.Textbox(label="Generated Content", lines=15, placeholder="Results...", show_label=False)

    # ================== Logic & Events ==================

    def perform_login(name, id_val):
        if not name.strip() or not id_val.strip():
            return {login_msg: gr.update(value="❌ Please enter both Name and ID", visible=True)}
        
        # 登录成功：更新Header信息，隐藏登录页，显示主页
        welcome_text = f"🎓 **{name}** ({id_val})"
        return {
            login_view: gr.update(visible=False),
            main_view: gr.update(visible=True),
            student_info_disp: gr.update(value=welcome_text),
            login_msg: gr.update(visible=False),
            user_name_state: name,
            user_id_state: id_val
        }

    def perform_logout():
        # 登出：清空输入，隐藏主页，显示登录页
        return {
            login_view: gr.update(visible=True),
            main_view: gr.update(visible=False),
            login_name: "",
            login_id: "",
            student_info_disp: ""
        }

    login_btn.click(
        perform_login,
        inputs=[login_name, login_id],
        outputs=[login_view, main_view, student_info_disp, login_msg, user_name_state, user_id_state]
    )

    logout_btn.click(
        perform_logout,
        outputs=[login_view, main_view, login_name, login_id, student_info_disp]
    )

    # Existing Main App Logic
    def update_course_and_rag(file, doc_type_val):
        topics = extract_course_topics_from_file(file, doc_type_val)
        rag_chunks = build_rag_chunks_from_file(file, doc_type_val)
        status_md = f"✅ **File Loaded:** {doc_type_val}\n\nAnalyzing content for Memory Line..."
        return topics, rag_chunks, status_md

    syllabus_file.change(update_course_and_rag, [syllabus_file, doc_type], [course_outline_state, rag_chunks_state, session_status])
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