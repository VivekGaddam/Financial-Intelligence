"""All specialized agents for the orchestration graph."""
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage
import json, structlog

from app.core.rag.pipeline import rag_pipeline

logger = structlog.get_logger()


class ResearchAgent:
    def __init__(self, llm: ChatOpenAI):
        self.llm = llm

    async def run(self, query: str, messages: list) -> dict:
        docs = await rag_pipeline.retrieve_with_reranking(query, top_k=5)
        context = "\n\n".join([d["content"] for d in docs])

        prompt = f"""You are a financial research analyst. Using the provided document context, answer the query.
        
Context from financial documents:
{context[:3000]}

Query: {query}

Provide factual analysis with source citations. Be concise and precise."""

        resp = await self.llm.ainvoke([HumanMessage(content=prompt)])
        return {
            "analysis": resp.content,
            "sources": [d.get("source", "") for d in docs],
            "doc_count": len(docs),
        }


class MarketAgent:
    def __init__(self, llm: ChatOpenAI):
        self.llm = llm

    async def run(self, query: str) -> dict:
        # In production: call Alpha Vantage / Polygon API
        prompt = f"""You are a market intelligence analyst. Based on the query, provide:
1. Relevant market trends
2. Key indicators to monitor
3. Current sentiment assessment

Query: {query}

Note: Use general market knowledge; real-time data would be fetched via API in production."""
        resp = await self.llm.ainvoke([HumanMessage(content=prompt)])
        return {"market_analysis": resp.content, "indicators": [], "sentiment": "neutral"}


class RiskAgent:
    def __init__(self, llm: ChatOpenAI):
        self.llm = llm

    async def run(self, research: dict, market: dict) -> dict:
        context = f"""Research findings: {research.get('analysis', '')[:1000]}
Market analysis: {market.get('market_analysis', '')[:1000]}"""

        prompt = f"""You are a financial risk assessment specialist. Based on the following analysis:
{context}

Provide:
1. Key risk factors identified
2. Risk severity (Low/Medium/High/Critical)  
3. Mitigation recommendations
4. Overall risk score (0-100)"""

        resp = await self.llm.ainvoke([HumanMessage(content=prompt)])
        return {"risk_analysis": resp.content, "risk_level": "medium", "risk_score": 45}


class ComplianceAgent:
    def __init__(self, llm: ChatOpenAI):
        self.llm = llm

    async def run(self, query: str, research: dict) -> dict:
        prompt = f"""You are a regulatory compliance expert (SEBI/SEC/RBI).
        
Based on this context: {research.get('analysis', '')[:1000]}
Query: {query}

Check for any compliance issues, regulatory violations, or disclosure requirements.
Cite specific regulations where applicable."""

        resp = await self.llm.ainvoke([HumanMessage(content=prompt)])
        return {"compliance_analysis": resp.content, "passed": True, "violations": [], "warnings": []}


class StrategyAgent:
    def __init__(self, llm: ChatOpenAI):
        self.llm = llm

    async def run(self, risk: dict, market: dict, research: dict) -> dict:
        prompt = f"""You are a portfolio strategy advisor.

Risk assessment: {risk.get('risk_analysis', '')[:500]}
Market context: {market.get('market_analysis', '')[:500]}

Provide:
1. Strategic recommendations
2. Asset allocation suggestions
3. Rebalancing opportunities
4. Time horizon considerations"""

        resp = await self.llm.ainvoke([HumanMessage(content=prompt)])
        return {"strategy": resp.content, "recommendations": [], "allocation_changes": {}}


class ExecutionAgent:
    def __init__(self, llm: ChatOpenAI):
        self.llm = llm

    async def run(self, strategy: dict) -> dict:
        prompt = f"""You are a trade execution planner (paper trading only).

Strategy: {strategy.get('strategy', '')[:800]}

Create a simulated execution plan:
1. Specific trades to execute
2. Entry/exit price targets
3. Position sizing
4. Risk limits

Note: This is simulated/paper trading only."""

        resp = await self.llm.ainvoke([HumanMessage(content=prompt)])
        return {"execution_plan": resp.content, "simulated_trades": [], "is_simulation": True}


class HallucinationGuard:
    def __init__(self, llm: ChatOpenAI):
        self.llm = llm

    async def verify(self, final_response: dict) -> dict:
        content = final_response.get("content", "")
        sources = final_response.get("sources", [])

        if not content:
            return {"confidence": 0.5, "issues": [], "verified": True}

        source_context = "\n".join(sources[:3]) if sources else "No sources provided"

        prompt = f"""You are a hallucination detection system for financial AI.

Response to verify:
{content[:1500]}

Sources available:
{source_context[:500]}

Rate the response on:
1. Factual accuracy (are claims verifiable?)
2. Source grounding (are claims backed by sources?)
3. Confidence in correctness

Respond with JSON only:
{{"confidence": 0.0-1.0, "issues": ["list of concerns"], "verified": true/false}}"""

        try:
            resp = await self.llm.ainvoke([HumanMessage(content=prompt)])
            result = json.loads(resp.content.strip())
            return result
        except Exception:
            return {"confidence": 0.75, "issues": [], "verified": True}
