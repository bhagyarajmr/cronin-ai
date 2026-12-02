"""LangGraph workflow connecting the five agents."""
from typing import List, TypedDict

from langgraph.graph import END, StateGraph

import agents


class TutorState(TypedDict, total=False):
    student: str
    action: str            # new_problem | answer | hint | reveal
    user_input: str
    code_results: list
    problem: str
    analysis: dict
    confidence: str
    history: List[dict]
    hint_level: int
    attempts: int
    evaluation: dict
    progress: dict
    reply: str
    solved: bool
    revealed: bool


def build_graph():
    g = StateGraph(TutorState)
    g.add_node("orchestrator", agents.orchestrator_agent)
    g.add_node("analysis", agents.analysis_agent)
    g.add_node("evaluation", agents.evaluation_agent)
    g.add_node("progress", agents.progress_agent)
    g.add_node("tutor", agents.tutor_agent)
    g.set_entry_point("orchestrator")
    g.add_conditional_edges("orchestrator", agents.route,
                            {"analysis": "analysis", "evaluation": "evaluation",
                             "tutor": "tutor", "progress": "progress"})
    g.add_edge("analysis", "progress")
    g.add_edge("evaluation", "progress")
    g.add_edge("progress", "tutor")
    g.add_edge("tutor", END)
    return g.compile()
