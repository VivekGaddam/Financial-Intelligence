# supervisor.py
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage
import json


class SupervisorAgent:
    AGENT_SEQUENCE = {
        "research": ["market", "risk", "compliance", "strategy", "synthesize"],
        "risk": ["market", "risk", "synthesize"],
        "compliance": ["research", "compliance", "synthesize"],
        "market": ["market", "synthesize"],
        "general": ["research", "market", "risk", "compliance", "strategy", "synthesize"],
    }

    def __init__(self, llm: ChatOpenAI):
        self.llm = llm
        self._current_sequence = []
        self._sequence_idx = 0

    async def decide(self, state: dict) -> dict:
        if not self._current_sequence:
            intent = await self._classify_intent(state["query"])
            self._current_sequence = self.AGENT_SEQUENCE.get(intent, self.AGENT_SEQUENCE["general"])
            self._sequence_idx = 0

        if self._sequence_idx < len(self._current_sequence):
            next_agent = self._current_sequence[self._sequence_idx]
            self._sequence_idx += 1
        else:
            next_agent = "synthesize"
            self._current_sequence = []
            self._sequence_idx = 0

        return {"next_agent": next_agent, "intent": "financial_analysis"}

    async def _classify_intent(self, query: str) -> str:
        prompt = f"""Classify this financial query into one category:
- research (document analysis, SEC/SEBI filings)
- risk (portfolio risk, drawdown, volatility)
- compliance (regulatory check, violations)
- market (stock prices, trends, indicators)
- general (multi-faceted analysis)

Query: {query}
Respond with ONLY the category name."""
        resp = await self.llm.ainvoke([HumanMessage(content=prompt)])
        return resp.content.strip().lower()
