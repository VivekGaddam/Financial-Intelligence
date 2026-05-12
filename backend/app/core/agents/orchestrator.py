"""
LangGraph Multi-Agent Orchestrator
7 specialized agents coordinated by a Supervisor agent
"""
from typing import TypedDict, Annotated, Sequence, Literal
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver
from langchain_core.messages import BaseMessage, HumanMessage, AIMessage
from langchain_openai import ChatOpenAI
import operator
import json
import structlog

from app.config import settings
from app.core.agents.supervisor import SupervisorAgent
from app.core.agents.research_agent import ResearchAgent
from app.core.agents.risk_agent import RiskAgent
from app.core.agents.compliance_agent import ComplianceAgent
from app.core.agents.market_agent import MarketAgent
from app.core.agents.strategy_agent import StrategyAgent
from app.core.agents.execution_agent import ExecutionAgent
from app.core.agents.hallucination_guard import HallucinationGuard
from app.core.security.prompt_guard import PromptGuard

logger = structlog.get_logger()


class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], operator.add]
    query: str
    user_id: str
    thread_id: str
    next_agent: str
    research_output: dict
    market_output: dict
    risk_output: dict
    compliance_output: dict
    strategy_output: dict
    execution_output: dict
    hallucination_check: dict
    final_response: dict
    confidence: float
    requires_human_review: bool
    audit_data: dict


class FinancialOrchestrator:
    def __init__(self):
        self.llm = ChatOpenAI(model=settings.DEFAULT_MODEL, temperature=0)
        self.strong_llm = ChatOpenAI(model=settings.STRONG_MODEL, temperature=0)

        self.supervisor = SupervisorAgent(self.llm)
        self.research = ResearchAgent(self.llm)
        self.risk = RiskAgent(self.strong_llm)
        self.compliance = ComplianceAgent(self.strong_llm)
        self.market = MarketAgent(self.llm)
        self.strategy = StrategyAgent(self.strong_llm)
        self.execution = ExecutionAgent(self.llm)
        self.hallucination_guard = HallucinationGuard(self.strong_llm)
        self.prompt_guard = PromptGuard()

        self.graph = self._build_graph()

    def _build_graph(self) -> StateGraph:
        workflow = StateGraph(AgentState)

        # Add nodes
        workflow.add_node("prompt_security", self._prompt_security_node)
        workflow.add_node("supervisor", self._supervisor_node)
        workflow.add_node("research", self._research_node)
        workflow.add_node("market", self._market_node)
        workflow.add_node("risk", self._risk_node)
        workflow.add_node("compliance", self._compliance_node)
        workflow.add_node("strategy", self._strategy_node)
        workflow.add_node("execution", self._execution_node)
        workflow.add_node("hallucination_guard", self._hallucination_guard_node)
        workflow.add_node("human_review_check", self._human_review_check_node)
        workflow.add_node("synthesize", self._synthesize_node)

        # Entry point
        workflow.set_entry_point("prompt_security")

        # Security gate
        workflow.add_conditional_edges(
            "prompt_security",
            self._security_router,
            {"safe": "supervisor", "blocked": END}
        )

        # Supervisor routes to appropriate agents
        workflow.add_conditional_edges(
            "supervisor",
            self._supervisor_router,
            {
                "research": "research",
                "market": "market",
                "risk": "risk",
                "compliance": "compliance",
                "strategy": "strategy",
                "execution": "execution",
                "synthesize": "synthesize",
            }
        )

        # After each agent, go back to supervisor for next step or synthesize
        for agent in ["research", "market", "risk", "compliance", "strategy", "execution"]:
            workflow.add_edge(agent, "supervisor")

        # Hallucination check before final output
        workflow.add_edge("synthesize", "hallucination_guard")
        workflow.add_edge("hallucination_guard", "human_review_check")

        # Human review check — either done or escalate
        workflow.add_conditional_edges(
            "human_review_check",
            self._human_review_router,
            {"done": END, "escalate": END}  # Both end, but audit log differs
        )

        memory = MemorySaver()
        return workflow.compile(checkpointer=memory)

    # ── Node implementations ──────────────────────────────────────────────────

    async def _prompt_security_node(self, state: AgentState) -> AgentState:
        result = await self.prompt_guard.check(state["query"])
        if result["is_injection"]:
            logger.warning("Prompt injection detected", score=result["score"])
            state["final_response"] = {
                "error": "Security violation detected",
                "blocked": True,
                "score": result["score"]
            }
        return state

    async def _supervisor_node(self, state: AgentState) -> AgentState:
        decision = await self.supervisor.decide(state)
        state["next_agent"] = decision["next_agent"]
        state["audit_data"] = state.get("audit_data", {})
        state["audit_data"]["supervisor_decision"] = decision
        return state

    async def _research_node(self, state: AgentState) -> AgentState:
        output = await self.research.run(state["query"], state.get("messages", []))
        state["research_output"] = output
        return state

    async def _market_node(self, state: AgentState) -> AgentState:
        output = await self.market.run(state["query"])
        state["market_output"] = output
        return state

    async def _risk_node(self, state: AgentState) -> AgentState:
        output = await self.risk.run(
            state.get("research_output", {}),
            state.get("market_output", {})
        )
        state["risk_output"] = output
        return state

    async def _compliance_node(self, state: AgentState) -> AgentState:
        output = await self.compliance.run(
            state["query"],
            state.get("research_output", {})
        )
        state["compliance_output"] = output
        return state

    async def _strategy_node(self, state: AgentState) -> AgentState:
        output = await self.strategy.run(
            state.get("risk_output", {}),
            state.get("market_output", {}),
            state.get("research_output", {})
        )
        state["strategy_output"] = output
        return state

    async def _execution_node(self, state: AgentState) -> AgentState:
        output = await self.execution.run(state.get("strategy_output", {}))
        state["execution_output"] = output
        return state

    async def _hallucination_guard_node(self, state: AgentState) -> AgentState:
        check = await self.hallucination_guard.verify(state["final_response"])
        state["hallucination_check"] = check
        state["confidence"] = check["confidence"]
        return state

    async def _human_review_check_node(self, state: AgentState) -> AgentState:
        confidence = state.get("confidence", 1.0)
        threshold = settings.HUMAN_REVIEW_CONFIDENCE_THRESHOLD
        state["requires_human_review"] = confidence < threshold
        if state["requires_human_review"]:
            logger.info("Escalating to human review", confidence=confidence)
        return state

    async def _synthesize_node(self, state: AgentState) -> AgentState:
        all_outputs = {
            "research": state.get("research_output", {}),
            "market": state.get("market_output", {}),
            "risk": state.get("risk_output", {}),
            "compliance": state.get("compliance_output", {}),
            "strategy": state.get("strategy_output", {}),
            "execution": state.get("execution_output", {}),
        }
        synthesis_prompt = f"""
        Synthesize the following agent outputs into a coherent financial intelligence report.
        Query: {state['query']}
        Agent Outputs: {json.dumps(all_outputs, indent=2)}
        
        Provide a structured response with:
        1. Executive Summary
        2. Key Findings (with source citations)
        3. Risk Assessment
        4. Compliance Status
        5. Recommendations
        6. Confidence Level
        """
        response = await self.strong_llm.ainvoke([HumanMessage(content=synthesis_prompt)])
        state["final_response"] = {
            "content": response.content,
            "sources": self._extract_sources(all_outputs),
            "agent_outputs": all_outputs,
        }
        return state

    # ── Routers ───────────────────────────────────────────────────────────────

    def _security_router(self, state: AgentState) -> Literal["safe", "blocked"]:
        if state.get("final_response", {}).get("blocked"):
            return "blocked"
        return "safe"

    def _supervisor_router(self, state: AgentState) -> str:
        return state.get("next_agent", "synthesize")

    def _human_review_router(self, state: AgentState) -> Literal["done", "escalate"]:
        return "escalate" if state.get("requires_human_review") else "done"

    def _extract_sources(self, outputs: dict) -> list:
        sources = []
        for agent, output in outputs.items():
            if isinstance(output, dict) and "sources" in output:
                sources.extend(output["sources"])
        return sources

    async def run(self, query: str, user_id: str, thread_id: str) -> dict:
        initial_state = AgentState(
            messages=[HumanMessage(content=query)],
            query=query,
            user_id=user_id,
            thread_id=thread_id,
            next_agent="",
            research_output={},
            market_output={},
            risk_output={},
            compliance_output={},
            strategy_output={},
            execution_output={},
            hallucination_check={},
            final_response={},
            confidence=1.0,
            requires_human_review=False,
            audit_data={},
        )
        config = {"configurable": {"thread_id": thread_id}}
        result = await self.graph.ainvoke(initial_state, config=config)
        return result


orchestrator = FinancialOrchestrator()
