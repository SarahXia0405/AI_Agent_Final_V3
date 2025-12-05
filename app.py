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

# ================== CSS (Trademark Style) ==================
CUSTOM_CSS = """
/* Header */
.header-container {
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 20px; background-color: #ffffff;
    border-bottom: 2px solid #f3f4f6; margin-bottom: 15px;
}

/* User Guide Accordion */
.user-guide-item { margin-bottom: 5px; }

/* === Trademark Style Question Mark Buttons === */
.tm-help-btn {
    display: inline-block !important;
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
    padding: 0 !important;
    color: #9ca3af !important; /* Light Grey */
    font-size: 14px !important; /* Small font */
    line-height: 1 !important;
    min-width: auto !important;
    width: 20px !important;
    height: 20px !important;
    margin-top: -8px !important; /* Lift up like superscript */
    margin-left: 0px !important;
    cursor: pointer !important;
    vertical-align: top !important;
    z-index: 10;
}
.tm-help-btn:hover {
    color: #4b5563 !important; /* Darker grey on hover */
    transform: scale(1.1);
}

/* Container to hold Text + TM-Button tightly */
.label-row {
    display: flex !important;
    align-items: center !important;
    gap: 0px !important; /* No gap between text and ? */
    margin-bottom: 5px !important;
    width: fit-content !important;
}

/* Remove default Markdown margins for tight layout */
.tight-label p {
    margin: 0 !important;
    font-weight: bold;
    font-size: 1rem;
    line-height: 1.2;
}

/* Memory Line Box */
.memory-line-box {
    border: 1px solid #e5e7eb; padding: 12px; border-radius: 8px;
    background-color: #f9fafb; height: 100%;
    display: flex; flex-direction: column; justify-content: space-between;
}

/* Action Buttons Row */
.action-row {
    display: flex !important;
    align-items: center !important;
    margin-bottom: 5px !important;
}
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
                    <div style="font-size: 34px; font-weight: 800; line-height: 1.1; color: #000;">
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
            
            # Learning Mode Title + Trademark (?)
            with gr.Row(elem_classes="label-row"):
                gr.Markdown("Learning Mode", elem_classes="tight-label")
                mode_help_btn = gr.Button("?", elem_classes="tm-help-btn")

            learning_mode = gr.Radio(
                choices=LEARNING_MODES,
                value="Concept Explainer",
                label=None, 
                show_label=False,
                info="Select style"
            )

            # User Guide Accordion
            with gr.Accordion("User Guide", open=True):
                # Using lambda to defer content loading isn't necessary here, simple strings work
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
                    with gr.Row(elem_classes="label-row"):
                        gr.Markdown("Upload Course File", elem_classes="tight-label")
                        file_help_btn = gr.Button("?", elem_classes="tm-help-btn") # Added help here too for consistency
                    
                    syllabus_file = gr.File(file_types=[".docx", ".pdf", ".pptx"], file_count="single", height=100, show_label=False)
                    doc_type = gr.Dropdown(choices=DOC_TYPES, value="Syllabus", label="File type", container=False)
                
                # Memory Line
                with gr.Column(scale=1):
                    with gr.Group(elem_classes="memory-line-box"):
                        # Title Row (TM Style)
                        with gr.Row(elem_classes="label-row"):
                             gr.Markdown("Memory Line", elem_classes="tight-label")
                             ml_help_btn = gr.Button("?", elem_classes="tm-help-btn")
                        
                        # Progress Bar HTML
                        gr.HTML(
                            f"""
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
                        # Review Button (Inside the box)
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
            
            # Action: Export
            with gr.Row(elem_classes="action-row", variant="compact"):
                export_btn = gr.Button("Export Conversation", size="sm", scale=10)
                export_help_btn = gr.Button("?", elem_classes="tm-help-btn", scale=1) # The TM button
            
            # Action: Quiz
            with gr.Row(elem_classes="action-row", variant="compact"):
                quiz_btn = gr.Button("Let's Try (Micro-Quiz)", size="sm", scale=10)
                quiz_help_btn = gr.Button("?", elem_classes="tm-help-btn", scale=1)
            
            # Action: Summary
            with gr.Row(elem_classes="action-row", variant="compact"):
                summary_btn = gr.Button("Summarization", size="sm", scale=10)
                summary_help_btn = gr.Button("?", elem_classes="tm-help-btn", scale=1)
            
            gr.Markdown("### Results")
            result_display = gr.Textbox(label="Generated Content", lines=15, placeholder="Results...", show_label=False)

    # ================== Logic Bindings ==================
    # Help Buttons (Pop-ups)
    mode_help_btn.click(lambda: gr.Info(USER_GUIDE_SECTIONS["mode_definition"], title="Mode Definition"))
    file_help_btn.click(lambda: gr.Info(USER_GUIDE_SECTIONS["how_files"], title="How Files Work"))
    ml_help_btn.click(lambda: gr.Info(USER_GUIDE_SECTIONS["memory_line"], title="Memory Line"))
    export_help_btn.click(lambda: gr.Info(USER_GUIDE_SECTIONS["export_conversation"], title="Export"))
    quiz_help_btn.click(lambda: gr.Info(USER_GUIDE_SECTIONS["micro_quiz"], title="Micro-Quiz"))
    summary_help_btn.click(lambda: gr.Info(USER_GUIDE_SECTIONS["summarization"], title="Summarization"))

    # Core Logic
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