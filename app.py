rag_context = retrieve_relevant_chunks(message, rag_chunks or [])

# 如果完全检索不到任何与 Module 10 文档相关的内容，就认定为 out-of-scope
if (not rag_context) and doc_type_val in ["Syllabus", "Reading", "Module 10"]:
    out_msg = (
        "For this experiment, I'm only allowed to discuss **Module 10 – "
        "Responsible AI (Alto, 2024, Chapter 12)** and the uploaded Module 10 materials.\n\n"
        "Your question seems to be outside this scope. Could you please rephrase it "
        "to focus on Responsible AI topics (risks, mitigation layers, regulations, etc.)?"
    )
    new_history = (chat_history or []) + [[message, out_msg]]

    # 也可以顺便记一条“out_of_scope”日志
    try:
        log_event(
            {
                "experiment_id": "RESP_AI_W10",
                "student_id": user_id_val or "ANON",
                "event_type": "out_of_scope",
                "timestamp": time.time(),
                "latency_ms": 0,
                "question": message,
                "answer": out_msg,
                "model_name": model_name_val,
                "language": resolved_lang,
                "learning_mode": mode_val,
            }
        )
    except Exception as e:
        print("log_event error:", e)

    new_status = render_session_status(
        mode_val or "Concept Explainer",
        weaknesses or [],
        cognitive_state or {"confusion": 0, "mastery": 0},
    )
    return "", new_history, weaknesses, cognitive_state, new_status
